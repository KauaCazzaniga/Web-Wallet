// Serviço: bcbService
// Responsabilidade: camada anticorrupção entre o SGS do Banco Central e o domínio. Busca,
//   cacheia em RateSeries e degrada sem derrubar nada (RR-8). O formato do BCB
//   ("dd/MM/yyyy", número como string, campo `dataFim` em algumas séries) morre nesta
//   fronteira: para dentro só circula { data: Date, valor: Number }.
// Depende de: axios, models/RateSeries
//
// Trocar de fonte no futuro (brapi, B3) é trocar este arquivo — nenhuma regra de negócio
// conhece o BCB.

'use strict';

const axios = require('axios');
const RateSeries = require('../models/RateSeries');

/**
 * Dependências injetáveis. `vi.mock` **não** intercepta `require()` CJS neste projeto
 * (ver a nota de testes no CLAUDE.md raiz), então o teste substitui aqui.
 */
const _deps = {
    axios,
    RateSeries,
    agora: () => new Date(),
};

/** Séries do SGS que o motor de rendimento consome. */
const SERIES = Object.freeze({
    CDI:        Object.freeze({ codigo: 12,  nome: 'CDI diário (% a.d.)',            periodicidade: 'diaria' }),
    SELIC:      Object.freeze({ codigo: 11,  nome: 'Selic diária (% a.d.)',          periodicidade: 'diaria' }),
    IPCA:       Object.freeze({ codigo: 433, nome: 'IPCA mensal (%)',                periodicidade: 'mensal' }),
    POUPANCA:   Object.freeze({ codigo: 195, nome: 'Poupança — rendimento mensal',   periodicidade: 'diaria' }),
    SELIC_META: Object.freeze({ codigo: 432, nome: 'Meta Selic definida pelo Copom', periodicidade: 'diaria' }),
});

/** Indexador do domínio → chave da série que o alimenta. */
const SERIE_DO_INDEXADOR = Object.freeze({
    CDI: 'CDI',
    SELIC: 'SELIC',
    IPCA: 'IPCA',
    POUPANCA: 'POUPANCA',
    // Prefixado não tem série própria: usa o calendário de dias úteis (CDI).
    PRE: null,
});

const BASE_URL = 'https://api.bcb.gov.br/dados/serie';

/** Timeout curto: o BCB é dependência de terceiro numa rota de leitura (RR-8). */
const TIMEOUT_MS = 8000;

/**
 * Janela máxima aceita pelo SGS em série diária. Acima disso a API responde **HTTP 406**
 * com "O sistema aceita uma janela de consulta de, no máximo, 10 anos". Usamos 9 anos por
 * bloco para não encostar no limite.
 */
const ANOS_POR_BLOCO = 9;

/** Primeira carga: fundo de histórico suficiente para qualquer ativo de pessoa física. */
const ANO_INICIAL_PADRAO = 2000;

/** Convenção de 252 dias úteis — usada só para anualizar a taxa diária nos indicadores. */
const DIAS_UTEIS_ANO = 252;

// ─────────────────────────────────────────────────────────────
// FRONTEIRA — conversão do formato do BCB (funções puras)
// ─────────────────────────────────────────────────────────────

/**
 * "18/08/2026" → Date na meia-noite UTC. O motor compara datas em espaço UTC-meia-noite.
 * @param {*} texto
 * @returns {Date|null}
 */
const parseDataBr = (texto) => {
    const casa = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(texto ?? '').trim());
    if (!casa) return null;
    const [, dia, mes, ano] = casa;
    const data = new Date(Date.UTC(Number(ano), Number(mes) - 1, Number(dia)));
    return Number.isNaN(data.getTime()) ? null : data;
};

/**
 * Date → "dd/MM/yyyy", como o SGS exige nos parâmetros de consulta.
 * @param {Date} data
 * @returns {string}
 */
const formatarDataBr = (data) => {
    const dia = String(data.getUTCDate()).padStart(2, '0');
    const mes = String(data.getUTCMonth() + 1).padStart(2, '0');
    return `${dia}/${mes}/${data.getUTCFullYear()}`;
};

/**
 * Ponto cru do BCB → ponto do domínio. Descarta o que não converte (incluindo o campo
 * `dataFim`, que só existe na série da poupança e não interessa ao motor).
 * @param {*} bruto
 * @returns {{data: Date, valor: number}|null}
 */
const normalizarPonto = (bruto) => {
    if (!bruto || typeof bruto !== 'object') return null;
    const data = parseDataBr(bruto.data);
    const valor = Number(String(bruto.valor ?? '').replace(',', '.'));
    if (!data || !Number.isFinite(valor)) return null;
    return { data, valor };
};

/**
 * Funde pontos existentes com os recém-buscados, em ordem cronológica e **sem duplicar
 * data**. O ponto novo vence o antigo (o BCB revisa valor publicado).
 * @param {Array} existentes
 * @param {Array} novos
 * @returns {Array<{data: Date, valor: number}>}
 */
const mesclarPontos = (existentes, novos) => {
    const porData = new Map();
    const acumular = (lista) => {
        for (const ponto of Array.isArray(lista) ? lista : []) {
            const data = ponto && ponto.data instanceof Date ? ponto.data : new Date(ponto && ponto.data);
            const valor = Number(ponto && ponto.valor);
            if (Number.isNaN(data.getTime()) || !Number.isFinite(valor)) continue;
            porData.set(data.getTime(), { data, valor });
        }
    };
    acumular(existentes);
    acumular(novos);

    return [...porData.values()].sort((a, b) => a.data.getTime() - b.data.getTime());
};

/**
 * Quebra `[inicio, fim]` em blocos de no máximo `anos` — o SGS devolve 406 acima de 10
 * anos em série diária.
 * @param {Date} inicio
 * @param {Date} fim
 * @param {number} [anos]
 * @returns {Array<{inicio: Date, fim: Date}>} vazio quando inicio > fim
 */
const blocosDeJanela = (inicio, fim, anos = ANOS_POR_BLOCO) => {
    const blocos = [];
    if (!inicio || !fim || inicio.getTime() > fim.getTime()) return blocos;

    let cursor = inicio;
    while (cursor.getTime() <= fim.getTime()) {
        const limite = new Date(Date.UTC(cursor.getUTCFullYear() + anos, cursor.getUTCMonth(), cursor.getUTCDate()));
        const fimDoBloco = limite.getTime() < fim.getTime() ? limite : fim;
        blocos.push({ inicio: cursor, fim: fimDoBloco });
        if (fimDoBloco.getTime() >= fim.getTime()) break;
        cursor = new Date(fimDoBloco.getTime() + 86400000);
    }
    return blocos;
};

/**
 * Frescor do cache (RR-7): uma ida à rede por série por dia. Sincronizado hoje → não fala
 * com o BCB de novo, mesmo que a série tenha ganhado ponto no meio do dia (o rendimento
 * exclui o dia corrente, então nada mudaria).
 * @param {{sincronizadoEm: *}} doc
 * @param {Date} agora
 * @returns {boolean}
 */
const precisaSincronizar = (doc, agora) => {
    if (!doc || !doc.sincronizadoEm) return true;
    const ultimo = doc.sincronizadoEm instanceof Date ? doc.sincronizadoEm : new Date(doc.sincronizadoEm);
    if (Number.isNaN(ultimo.getTime())) return true;
    const diaDe = (d) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    return diaDe(ultimo) < diaDe(agora);
};

// ─────────────────────────────────────────────────────────────
// BUSCA E CACHE
// ─────────────────────────────────────────────────────────────

/**
 * Busca um intervalo de uma série no SGS e devolve pontos já normalizados.
 * @param {number} codigo
 * @param {Date} inicio
 * @param {Date} fim
 * @returns {Promise<Array<{data: Date, valor: number}>>}
 */
const buscarNaFonte = async (codigo, inicio, fim) => {
    const url = `${BASE_URL}/bcdata.sgs.${codigo}/dados?formato=json`
        + `&dataInicial=${formatarDataBr(inicio)}&dataFinal=${formatarDataBr(fim)}`;

    const resposta = await _deps.axios.get(url, { timeout: TIMEOUT_MS });
    const dados = resposta && resposta.data;
    if (!Array.isArray(dados)) return [];
    return dados.map(normalizarPonto).filter(Boolean);
};

/** Documento vazio devolvido quando não há cache nem rede — nunca lança (RR-8). */
const serieVazia = (meta) => ({
    codigo: meta.codigo,
    nome: meta.nome,
    periodicidade: meta.periodicidade,
    pontos: [],
    sincronizadoEm: null,
});

/**
 * Série pronta para uso: do cache quando fresco, senão busca **só o delta** a partir do
 * último ponto conhecido e persiste. Qualquer falha externa devolve o cache como está
 * (RR-8) — o rendimento pode ficar velho, nunca zerado.
 *
 * @param {string} chave - chave de SERIES ('CDI', 'IPCA', ...)
 * @returns {Promise<{codigo: number, pontos: Array, sincronizadoEm: Date|null}>}
 */
const obterSerie = async (chave) => {
    const meta = SERIES[chave];
    if (!meta) return serieVazia({ codigo: 0, nome: '', periodicidade: 'diaria' });

    let doc = null;
    try {
        doc = await _deps.RateSeries.findOne({ codigo: meta.codigo });
    } catch {
        return serieVazia(meta);
    }

    const agora = _deps.agora();
    if (doc && !precisaSincronizar(doc, agora)) return doc;

    const pontosAtuais = (doc && doc.pontos) || [];
    const ultimo = pontosAtuais.length ? pontosAtuais[pontosAtuais.length - 1].data : null;
    const inicio = ultimo
        ? new Date(new Date(ultimo).getTime() + 86400000)
        : new Date(Date.UTC(ANO_INICIAL_PADRAO, 0, 1));

    try {
        const novos = [];
        for (const bloco of blocosDeJanela(inicio, agora)) {
            novos.push(...await buscarNaFonte(meta.codigo, bloco.inicio, bloco.fim));
        }

        if (!doc) {
            doc = new _deps.RateSeries({
                codigo: meta.codigo,
                nome: meta.nome,
                periodicidade: meta.periodicidade,
                pontos: [],
            });
        }
        doc.pontos = mesclarPontos(pontosAtuais, novos);
        doc.sincronizadoEm = agora;
        await doc.save();
        return doc;
    } catch {
        // BCB fora do ar (ou banco recusando a escrita): com cache, devolve o cache mesmo
        // velho; sem cache, devolve vazio e o ativo mantém o rendimento já persistido.
        return doc || serieVazia(meta);
    }
};

/**
 * Séries necessárias para calcular um conjunto de indexadores, no formato que
 * `utils/rendimento` consome. O CDI entra sempre: é o **calendário de dias úteis** de
 * todos os indexadores (RR-3).
 *
 * @param {string[]} [indexadores] - valores de taxaParser.INDEXADORES
 * @returns {Promise<{cdi: Array, selic: Array, ipca: Array, poupanca: Array, calendario: Array, sincronizadoEm: Date|null}>}
 */
const obterSeriesParaCalculo = async (indexadores = []) => {
    const necessarias = new Set(['CDI']);
    for (const indexador of indexadores) {
        const chave = SERIE_DO_INDEXADOR[indexador];
        if (chave) necessarias.add(chave);
    }

    const docs = {};
    for (const chave of necessarias) {
        docs[chave] = await obterSerie(chave);
    }

    const pontosDe = (chave) => (docs[chave] && docs[chave].pontos) || [];
    const sincronizados = Object.values(docs)
        .map((d) => d && d.sincronizadoEm)
        .filter(Boolean)
        .map((d) => new Date(d).getTime());

    return {
        cdi: pontosDe('CDI'),
        selic: pontosDe('SELIC'),
        ipca: pontosDe('IPCA'),
        poupanca: pontosDe('POUPANCA'),
        calendario: pontosDe('CDI'),
        sincronizadoEm: sincronizados.length ? new Date(Math.max(...sincronizados)) : null,
    };
};

/**
 * Data do último ponto relevante para um indexador — é contra ela que a guarda de frescor
 * do rendimento compara (RR-7). O calendário entra junto porque avança todo dia útil e o
 * prefixado depende só dele.
 *
 * @param {object} series - saída de obterSeriesParaCalculo
 * @param {string} indexador
 * @returns {Date|null}
 */
const ultimoPontoRelevante = (series, indexador) => {
    const chave = SERIE_DO_INDEXADOR[indexador];
    const candidatas = [series.calendario];
    if (chave === 'SELIC') candidatas.push(series.selic);
    if (chave === 'IPCA') candidatas.push(series.ipca);
    if (chave === 'POUPANCA') candidatas.push(series.poupanca);

    const datas = candidatas
        .filter((pontos) => Array.isArray(pontos) && pontos.length)
        .map((pontos) => new Date(pontos[pontos.length - 1].data).getTime())
        .filter((t) => !Number.isNaN(t));

    return datas.length ? new Date(Math.max(...datas)) : null;
};

/** Último valor publicado de uma série, ou null. */
const ultimoValor = (doc) => {
    const pontos = (doc && doc.pontos) || [];
    if (!pontos.length) return null;
    const valor = Number(pontos[pontos.length - 1].valor);
    return Number.isFinite(valor) ? valor : null;
};

/**
 * Indicadores do dia, para a UI mostrar de onde vem o número.
 * `cdiAnual` é a taxa diária anualizada na convenção de 252 — é assim que o próprio BCB
 * publica a série 4389, que serve de âncora ao motor.
 *
 * Cada série falha isolada: uma indisponível vira `null`, não derruba as outras (RR-8).
 * @returns {Promise<{cdiAnual: number|null, selicMeta: number|null, ipcaMensal: number|null, poupancaMensal: number|null, atualizadoEm: Date|null}>}
 */
const obterIndicadores = async () => {
    const [cdi, selicMeta, ipca, poupanca] = await Promise.all([
        obterSerie('CDI'),
        obterSerie('SELIC_META'),
        obterSerie('IPCA'),
        obterSerie('POUPANCA'),
    ]);

    const diario = ultimoValor(cdi);
    const anualizar = (taxaDiaria) => (taxaDiaria === null
        ? null
        : Math.round((Math.pow(1 + taxaDiaria / 100, DIAS_UTEIS_ANO) - 1) * 10000) / 100);

    const carimbos = [cdi, selicMeta, ipca, poupanca]
        .map((d) => d && d.sincronizadoEm)
        .filter(Boolean)
        .map((d) => new Date(d).getTime());

    return {
        cdiAnual: anualizar(diario),
        selicMeta: ultimoValor(selicMeta),
        ipcaMensal: ultimoValor(ipca),
        poupancaMensal: ultimoValor(poupanca),
        atualizadoEm: carimbos.length ? new Date(Math.max(...carimbos)) : null,
    };
};

module.exports = {
    _deps,
    SERIES,
    SERIE_DO_INDEXADOR,
    ANOS_POR_BLOCO,
    parseDataBr,
    formatarDataBr,
    normalizarPonto,
    mesclarPontos,
    blocosDeJanela,
    precisaSincronizar,
    obterSerie,
    obterSeriesParaCalculo,
    ultimoPontoRelevante,
    obterIndicadores,
};
