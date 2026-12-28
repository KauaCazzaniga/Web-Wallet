// Módulo: rendimento
// Responsabilidade: acumular o rendimento de um ativo de renda fixa a partir das suas
//   parcelas datadas (aportes/saques) e da série publicada do indexador. Função pura,
//   sem I/O e sem banco — alvo primário de teste de domínio (RR-2..RR-6).
// Depende de: utils/taxaParser (enum de indexadores), utils/tributacao (IR/IOF por parcela)

'use strict';

const { INDEXADORES } = require('./taxaParser');
const { tributosDoAporte } = require('./tributacao');

/** Convenção da renda fixa brasileira: 252 dias úteis por ano. */
const DIAS_UTEIS_ANO = 252;

/** Milissegundos em um dia — usado só para o prazo em dias corridos (faixa de IR/IOF). */
const MS_POR_DIA = 86400000;

/** Guarda de sanidade do laço de aniversários da poupança (100 anos de períodos). */
const MAX_PERIODOS_POUPANCA = 1200;

/** Resultado neutro: taxa não interpretável, sem parcela ou sem série. */
const SEM_RENDIMENTO = Object.freeze({ bruto: 0, iof: 0, ir: 0, liquido: 0 });

/**
 * Normaliza uma data para a meia-noite **UTC** do seu dia UTC.
 *
 * Todo o motor compara datas em espaço UTC-meia-noite porque é assim que as duas pontas
 * chegam: o BCB publica "dd/MM/yyyy" (dia de calendário, sem hora) e a transação nasce de
 * um "YYYY-MM-DD" do frontend, que o Mongoose converte em meia-noite UTC. Misturar isso
 * com o fuso local deslocaria a parcela um dia — um dia útil de juros a mais ou a menos.
 *
 * @param {*} valor
 * @returns {Date|null} null para entrada inválida
 */
const diaUtc = (valor) => {
    if (valor === null || valor === undefined) return null;
    const d = valor instanceof Date ? valor : new Date(valor);
    if (Number.isNaN(d.getTime())) return null;
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
};

/**
 * Primeiro dia (UTC) de uma competência "YYYY-MM".
 * @param {*} competencia
 * @returns {Date|null}
 */
const primeiroDiaDaCompetencia = (competencia) => {
    const texto = String(competencia ?? '');
    if (!/^\d{4}-\d{2}$/.test(texto)) return null;
    const [ano, mes] = texto.split('-').map(Number);
    if (mes < 1 || mes > 12) return null;
    return new Date(Date.UTC(ano, mes - 1, 1));
};

/**
 * Soma meses a uma data mantendo o dia do mês, **sem transbordar**: 31/01 + 1 mês é
 * 28/02, não 03/03. O aniversário da poupança é uma data de calendário, e transbordar
 * criaria um período extra que o banco não paga.
 * @param {Date} data
 * @param {number} meses
 * @returns {Date}
 */
const adicionarMeses = (data, meses) => {
    const ano = data.getUTCFullYear();
    const mes = data.getUTCMonth();
    const dia = data.getUTCDate();
    const ultimoDiaDoAlvo = new Date(Date.UTC(ano, mes + meses + 1, 0)).getUTCDate();
    return new Date(Date.UTC(ano, mes + meses, Math.min(dia, ultimoDiaDoAlvo)));
};

/**
 * Pontos publicados dentro da janela **semiaberta** [inicio, fim) (RR-3):
 * o dia da aplicação conta, o dia corrente não.
 * @param {Array<{data:*, valor:*}>} pontos
 * @param {Date} inicio
 * @param {Date} fim
 * @returns {Array<{data: Date, valor: number}>}
 */
const pontosNaJanela = (pontos, inicio, fim) => {
    if (!Array.isArray(pontos)) return [];
    const de = inicio.getTime();
    const ate = fim.getTime();
    const dentro = [];
    for (const ponto of pontos) {
        const data = diaUtc(ponto && ponto.data);
        const valor = Number(ponto && ponto.valor);
        if (!data || !Number.isFinite(valor)) continue;
        if (data.getTime() < de || data.getTime() >= ate) continue;
        dentro.push({ data, valor });
    }
    return dentro;
};

/**
 * Dias úteis da janela. **As datas publicadas na série diária são o calendário de dias
 * úteis** (RR-3): o BCB não publica em fim de semana nem em feriado, então feriado sai de
 * graça e não precisamos da tabela da B3.
 * @param {Array} calendario - série diária (CDI)
 * @param {Date} inicio
 * @param {Date} fim
 * @returns {number}
 */
const contarDiasUteis = (calendario, inicio, fim) => pontosNaJanela(calendario, inicio, fim).length;

/**
 * Fator do spread anual pro-rata em dias úteis: (1 + s)^(du/252).
 * @param {number} spread - fração anual (0.055 = +5,5% a.a.)
 * @param {number} diasUteis
 * @returns {number}
 */
const fatorSpread = (spread, diasUteis) => {
    const s = Number(spread) || 0;
    if (s === 0 || diasUteis <= 0) return 1;
    return Math.pow(1 + s, diasUteis / DIAS_UTEIS_ANO);
};

/**
 * Fator acumulado de uma série **diária** (CDI/Selic): Π_d (1 + (v_d/100) × p).
 *
 * O percentual incide sobre a **taxa diária**, nunca sobre o fator (RR-4) — é a convenção
 * de mercado para "% do CDI", e (1 + v_d/100)^p daria número diferente em prazo longo.
 *
 * @param {Array} pontos
 * @param {Date} inicio
 * @param {Date} fim
 * @param {number} percentual - 1.10 para "110% do CDI"
 * @returns {number} 1 quando não há ponto na janela (nunca NaN)
 */
const fatorDiario = (pontos, inicio, fim, percentual) => {
    const p = Number.isFinite(Number(percentual)) ? Number(percentual) : 1;
    return pontosNaJanela(pontos, inicio, fim)
        .reduce((fator, ponto) => fator * (1 + (ponto.valor / 100) * p), 1);
};

/**
 * Fator acumulado de uma série **mensal** (IPCA): Π_m (1 + (v_m/100) × p) sobre os meses
 * de referência **inteiramente contidos** na janela. Mês de referência incompleto é
 * ignorado — o índice do mês corrente ainda não existe para quem aplicou no meio dele.
 *
 * @param {Array} pontos - `data` = primeiro dia do mês de referência
 * @param {Date} inicio
 * @param {Date} fim
 * @param {number} percentual
 * @returns {number}
 */
const fatorMensal = (pontos, inicio, fim, percentual) => {
    if (!Array.isArray(pontos)) return 1;
    const p = Number.isFinite(Number(percentual)) ? Number(percentual) : 1;

    return pontos.reduce((fator, ponto) => {
        const referencia = diaUtc(ponto && ponto.data);
        const valor = Number(ponto && ponto.valor);
        if (!referencia || !Number.isFinite(valor)) return fator;

        const proximoMes = new Date(Date.UTC(referencia.getUTCFullYear(), referencia.getUTCMonth() + 1, 1));
        // O mês só entra se começou depois da aplicação e já fechou dentro da janela.
        if (referencia.getTime() < inicio.getTime()) return fator;
        if (proximoMes.getTime() > fim.getTime()) return fator;

        return fator * (1 + (valor / 100) * p);
    }, 1);
};

/**
 * Taxa vigente numa data: o último ponto publicado em `data <= alvo`.
 * @param {Array} pontos
 * @param {Date} alvo
 * @returns {number|null}
 */
const taxaVigente = (pontos, alvo) => {
    if (!Array.isArray(pontos)) return null;
    let melhorData = null;
    let melhorValor = null;
    for (const ponto of pontos) {
        const data = diaUtc(ponto && ponto.data);
        const valor = Number(ponto && ponto.valor);
        if (!data || !Number.isFinite(valor)) continue;
        if (data.getTime() > alvo.getTime()) continue;
        if (!melhorData || data.getTime() > melhorData.getTime()) {
            melhorData = data;
            melhorValor = valor;
        }
    }
    return melhorValor;
};

/**
 * Fator da **poupança**: Π_k (1 + r_k/100) sobre cada aniversário mensal **completo**
 * desde a parcela. Período incompleto rende zero — a poupança não paga pro-rata, e é por
 * isso que 29 dias de aplicação rendem exatamente nada.
 *
 * @param {Array} pontos - série 195 (rendimento do período que começa naquela data)
 * @param {Date} inicio
 * @param {Date} fim
 * @returns {number}
 */
const fatorPoupanca = (pontos, inicio, fim) => {
    let fator = 1;
    for (let periodo = 0; periodo < MAX_PERIODOS_POUPANCA; periodo += 1) {
        const abertura = adicionarMeses(inicio, periodo);
        const vencimento = adicionarMeses(inicio, periodo + 1);
        if (vencimento.getTime() > fim.getTime()) break;
        const taxa = taxaVigente(pontos, abertura);
        if (taxa !== null) fator *= 1 + taxa / 100;
    }
    return fator;
};

/**
 * Fator acumulado de uma parcela entre `inicio` (inclusive) e `fim` (exclusive), conforme
 * o indexador interpretado (RR-4). Sem série na janela o fator é 1 — rendimento zero,
 * nunca NaN.
 *
 * @param {{indexador: string, percentual: number, spread: number, taxaAnual: number}} interpretacao
 * @param {Date} inicio
 * @param {Date} fim
 * @param {{cdi?: Array, selic?: Array, ipca?: Array, poupanca?: Array, calendario?: Array}} series
 * @returns {number}
 */
const fatorAcumulado = (interpretacao, inicio, fim, series = {}) => {
    if (!interpretacao || !inicio || !fim || inicio.getTime() >= fim.getTime()) return 1;

    const { indexador, percentual = 1, spread = 0, taxaAnual = 0 } = interpretacao;
    const calendario = series.calendario || series.cdi || [];

    switch (indexador) {
        case INDEXADORES.CDI:
        case INDEXADORES.SELIC: {
            const pontos = indexador === INDEXADORES.CDI ? series.cdi : series.selic;
            const diasUteis = contarDiasUteis(calendario, inicio, fim);
            return fatorDiario(pontos, inicio, fim, percentual) * fatorSpread(spread, diasUteis);
        }
        case INDEXADORES.IPCA: {
            const diasUteis = contarDiasUteis(calendario, inicio, fim);
            return fatorMensal(series.ipca, inicio, fim, percentual) * fatorSpread(spread, diasUteis);
        }
        case INDEXADORES.POUPANCA:
            return fatorPoupanca(series.poupanca, inicio, fim);
        case INDEXADORES.PRE: {
            const diasUteis = contarDiasUteis(calendario, inicio, fim);
            const taxa = Number(taxaAnual) || 0;
            if (taxa <= 0 || diasUteis <= 0) return 1;
            return Math.pow(1 + taxa, diasUteis / DIAS_UTEIS_ANO);
        }
        default:
            return 1;
    }
};

/** Arredonda para 2 casas (mesma regra de dinheiro do resto do backend). */
const arredondar = (valor) => Math.round((Number(valor) || 0) * 100) / 100;

/**
 * Parcelas datadas de um ativo: o `saldoBase` rende desde o **dia 1 de `mesInicio`** e cada
 * transação vinculada rende a partir da **sua própria data** (RR-2). Saque entra com sinal
 * negativo (RR-5), na mesma convenção de `utils/lancamentos.contribuicao`.
 *
 * Não existe `rendimentoBase` (RR-1.1): o rendimento já acumulado de um ativo antigo é
 * reconstruído pela própria curva a partir do `saldoBase`. Um campo informado à mão seria
 * contado duas vezes.
 *
 * @param {{saldoBase: *, mesInicio: *}} ativo
 * @param {Array<{data: *, valor: *}>} [parcelasDoLedger]
 * @returns {Array<{data: Date, valor: number}>} ordem cronológica
 */
const parcelasDoAtivo = (ativo, parcelasDoLedger = []) => {
    const parcelas = [];

    const base = Number(ativo && ativo.saldoBase);
    const abertura = primeiroDiaDaCompetencia(ativo && ativo.mesInicio);
    if (abertura && Number.isFinite(base) && base > 0) {
        parcelas.push({ data: abertura, valor: base });
    }

    for (const parcela of Array.isArray(parcelasDoLedger) ? parcelasDoLedger : []) {
        const data = diaUtc(parcela && parcela.data);
        const valor = Number(parcela && parcela.valor);
        if (!data || !Number.isFinite(valor) || valor === 0) continue;
        parcelas.push({ data, valor });
    }

    return parcelas.sort((a, b) => a.data.getTime() - b.data.getTime());
};

/**
 * Rendimento acumulado de um ativo: soma parcela a parcela `valor × (fator − 1)`, com piso
 * em 0 (RR-5), e tributa **cada parcela pelo seu próprio prazo** (RR-6) — dois aportes no
 * mesmo CDB podem cair em faixas de IR diferentes.
 *
 * O líquido usa max(0, bruto − tributos): quando há saque, os tributos das parcelas
 * positivas podem passar do bruto consolidado, e o líquido nunca pode superar o bruto nem
 * ficar negativo.
 *
 * @param {{parcelas?: Array, interpretacao?: object, tipo?: string, series?: object, hoje?: Date}} entrada
 * @returns {{bruto: number, iof: number, ir: number, liquido: number}}
 */
const calcularRendimento = ({ parcelas = [], interpretacao, tipo, series = {}, hoje = new Date() } = {}) => {
    const fim = diaUtc(hoje);
    if (!fim || !interpretacao || !interpretacao.calculavel) return { ...SEM_RENDIMENTO };

    let bruto = 0;
    let iof = 0;
    let ir = 0;

    for (const parcela of Array.isArray(parcelas) ? parcelas : []) {
        const inicio = diaUtc(parcela && parcela.data);
        const valor = Number(parcela && parcela.valor);
        if (!inicio || !Number.isFinite(valor) || valor === 0) continue;
        // Parcela de hoje (ou futura) ainda não rendeu: a janela é semiaberta (RR-3).
        if (inicio.getTime() >= fim.getTime()) continue;

        const fator = fatorAcumulado(interpretacao, inicio, fim, series);
        if (!Number.isFinite(fator)) continue;

        const rendimentoParcela = valor * (fator - 1);
        bruto += rendimentoParcela;

        if (rendimentoParcela > 0) {
            const diasCorridos = Math.round((fim.getTime() - inicio.getTime()) / MS_POR_DIA);
            const tributos = tributosDoAporte(rendimentoParcela, diasCorridos, tipo);
            iof += tributos.iof;
            ir += tributos.ir;
        }
    }

    const brutoFinal = Math.max(0, arredondar(bruto));
    return {
        bruto: brutoFinal,
        iof: arredondar(iof),
        ir: arredondar(ir),
        liquido: Math.max(0, arredondar(brutoFinal - iof - ir)),
    };
};

module.exports = {
    DIAS_UTEIS_ANO,
    diaUtc,
    primeiroDiaDaCompetencia,
    adicionarMeses,
    pontosNaJanela,
    contarDiasUteis,
    fatorSpread,
    fatorDiario,
    fatorMensal,
    fatorPoupanca,
    taxaVigente,
    fatorAcumulado,
    parcelasDoAtivo,
    calcularRendimento,
};
