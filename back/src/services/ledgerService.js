// Serviço: ledgerService
// Responsabilidade: operações do ledger (coleção `lancamentos`) reutilizadas por wallet, goal e
//   investment: criar lançamento, ler o mês, herdar limites e derivar o saldo dos destinos.
// Depende de: models Lancamento/Orcamento/Wallet/Goal/Investment, utils/lancamentos
//
// RP-0: `Wallet` aparece aqui só em `find`/`findOne` com `lean()`. O arquivo antigo é lido para o
// saldo dos cofrinhos (RP-11), o motor de rendimento e a herança de metas (RP-13). Nunca escrito.

'use strict';

const Lancamento = require('../models/Lancamento');
const Orcamento = require('../models/Orcamento');
const Wallet = require('../models/Wallet');
const Goal = require('../models/Goal');
const Investment = require('../models/Investment');
const ContaBancaria = require('../models/ContaBancaria');
const configInvestimentos = require('../config/investimentos');
const {
    destinoTipoEhValido,
    refInvestimentoEhValida,
    tipoInvestimentoEhValido,
    corHexEhValida,
    prazoEhValido,
    stringObrigatoria,
    sanitizarValor,
} = require('../utils/validators');
const {
    calcularResumo,
    contribuicao,
    dataDoDia,
    diaCivil,
    diaNaCompetencia,
    normalizarMovimento,
} = require('../utils/lancamentos');
const { filtroDono, membrosDe, donosDaLeitura } = require('../utils/escopo');
const { destinatarioDoLancamento } = require('./regraCategoriaService');

/** Fora das telas e das contas: o que o usuário excluiu e o pendente que sumiu do banco. */
const VISIVEL = Object.freeze({ deletadoEm: null, ausenteDesde: null });

/** `{ destinoTipo, destinoId }` com id em string, ou null. */
const extrairInvestimentoRef = (lancamento) => {
    const ref = lancamento?.investimentoRef;
    if (!ref?.destinoId) return null;
    return { destinoTipo: ref.destinoTipo, destinoId: String(ref.destinoId) };
};

/** Forma pública de um lançamento. Lista branca: `bruto` e os IDs externos não saem. */
const serializarLancamento = (doc) => {
    const l = typeof doc.toObject === 'function' ? doc.toObject() : doc;
    return {
        _id: l._id,
        usuario_id: l.usuario_id ? String(l.usuario_id) : null,
        data_hora: l.data_hora,
        competencia: l.competencia,
        tipo: l.tipo,
        direcao: l.direcao,
        categoria: l.categoria,
        categoriaEditada: Boolean(l.categoriaEditada),
        /** A quem a categoria pode ser ensinada (EC-10), ou null. */
        destinatario: destinatarioDoLancamento(l)?.nome ?? null,
        valor: l.valor,
        descricao: l.descricao,
        tags: l.tags || [],
        origem: l.origem,
        importadoViaPdf: l.origem === 'pdf',
        contaId: l.contaId ? String(l.contaId) : null,
        parcela: l.parcela
            ? { numero: l.parcela.numero, total: l.parcela.total, dataCompra: l.parcela.dataCompra ?? null }
            : null,
        situacao: l.situacao || 'confirmada',
        investimentoRef: extrairInvestimentoRef(l),
    };
};

/**
 * Monta um lançamento manual ou de PDF, aplicando a RP-10.
 * @param {string} usuario_id
 * @param {{ competencia, tipo, categoria, valor, descricao, tags?, data_hora?, origem?, investimentoRef? }} dados
 * @returns {object} pronto para create/insertMany
 */
const montarLancamento = (usuario_id, dados) => ({
    usuario_id,
    origem: dados.origem || 'manual',
    competencia: dados.competencia,
    data_hora: dataDoDia(diaCivil(dados.data_hora) || diaNaCompetencia(dados.competencia)),
    ...normalizarMovimento(dados),
    categoria: dados.categoria,
    valor: Number(dados.valor),
    descricao: dados.descricao,
    tags: Array.isArray(dados.tags) ? dados.tags : [],
    investimentoRef: dados.investimentoRef || null,
});

/**
 * Filtro de leitura dos lançamentos de uma requisição: os do espaço ou, com `?membro=`, os da
 * pessoa mais os de qualquer conta conjunta, que é "dos dois" (EC-5).
 * @returns {Promise<object>}
 */
const filtroDaLeitura = async (req) => {
    const daPessoa = filtroDono(donosDaLeitura(req));
    if (!req.membroFiltro) return daPessoa;
    const doEspaco = filtroDono(membrosDe(req));
    const conjuntas = await ContaBancaria.find({ ...doEspaco, conjunta: true }).select('_id').lean();
    if (!conjuntas.length) return daPessoa;
    return { $or: [daPessoa, { ...doEspaco, contaId: { $in: conjuntas.map((c) => c._id) } }] };
};

/**
 * @param {string|string[]} donos - uma pessoa ou os membros do espaço
 * @param {object} [filtro] - vindo de `filtroDaLeitura`, para restringir por pessoa
 */
const lancamentosDoMes = (donos, competencia, filtro = filtroDono(donos)) =>
    Lancamento.find({ ...filtro, competencia, ...VISIVEL }).sort({ data_hora: 1, _id: 1 }).lean();

const resumoDoMes = async (donos, competencia) =>
    calcularResumo(await lancamentosDoMes(donos, competencia));

/**
 * RP-13: limites do mês, herdados do orçamento anterior mais recente e, sem nenhum, da carteira
 * arquivada mais recente.
 *
 * EC-6: no espaço, o orçamento é um só, o de quem convidou (primeiro da lista). O da outra pessoa
 * continua gravado e só é usado enquanto o primeiro não tiver nenhum.
 * @param {string|string[]} donos - na ordem do espaço
 * @returns {Promise<Object<string, number>>}
 */
const obterLimites = async (donos, competencia) => {
    const pessoas = [].concat(donos);
    for (const pessoa of pessoas) {
        const orcamento = await Orcamento.findOne({ ...filtroDono(pessoa), competencia: { $lte: competencia } })
            .sort({ competencia: -1 }).lean();
        if (orcamento) return Object.fromEntries(orcamento.limites.map((l) => [l.categoria, l.valor]));
    }
    for (const pessoa of pessoas) {
        const arquivada = await Wallet.findOne(filtroDono(pessoa)).sort({ competencia: -1 }).select('limites_gastos').lean();
        const gravados = arquivada?.limites_gastos;
        const limites = gravados instanceof Map ? Object.fromEntries(gravados) : { ...gravados };
        if (Object.keys(limites).length) return limites;
    }
    return {};
};

// ── Saldo dos destinos ────────────────────────────────────────────────────────

/**
 * Movimentos vinculados a destinos, do arquivo e do ledger, na mesma forma.
 * @param {string|string[]} donos
 * @param {string} [destinoId] - restringe a um destino
 * @returns {Promise<Array<{ id: string, destinoId: string, data: Date, valor: number }>>}
 *          valor com sinal: aporte positivo, saque negativo
 */
const movimentosVinculados = async (donos, destinoId) => {
    const doDono = filtroDono(donos);
    const [carteiras, lancamentos] = await Promise.all([
        Wallet.find(doDono).lean(),
        Lancamento.find({
            ...doDono,
            ...VISIVEL,
            'investimentoRef.destinoId': destinoId || { $ne: null },
        }).lean(),
    ]);

    const movimentos = [];
    const acrescentar = (transacao, direcao) => {
        const ref = extrairInvestimentoRef(transacao);
        if (!ref || (destinoId && ref.destinoId !== String(destinoId))) return;
        const valor = contribuicao({ direcao, valor: transacao.valor });
        if (!Number.isFinite(valor) || valor === 0) return;
        movimentos.push({ id: String(transacao._id), destinoId: ref.destinoId, data: new Date(transacao.data_hora), valor });
    };

    for (const carteira of carteiras) {
        for (const transacao of carteira.transacoes || []) {
            // No arquivo a direção está no tipo: despesa saía do caixa para o destino.
            if (!transacao.deletadoEm) acrescentar(transacao, transacao.tipo === 'despesa' ? 'saida' : 'entrada');
        }
    }
    for (const lancamento of lancamentos) acrescentar(lancamento, lancamento.direcao);
    return movimentos;
};

const modeloDoDestino = (destinoTipo) => (destinoTipo === 'cofrinho' ? Goal : Investment);

/**
 * Saldo que o destino teria com os ajustes, sem gravar. É a checagem que antecede toda mutação:
 * resultado negativo vira 409.
 * @param {{ excluirIds?: string[], overrides?: Map<string, number>, extras?: number }} [ajustes]
 * @returns {Promise<number>}
 */
const projetarSaldoDestino = async (usuario_id, destinoTipo, destinoId, ajustes = {}) => {
    const excluidos = new Set((ajustes.excluirIds || []).map(String));
    const overrides = ajustes.overrides || new Map();
    const [movimentos, destino] = await Promise.all([
        movimentosVinculados(usuario_id, destinoId),
        modeloDoDestino(destinoTipo).findOne({ _id: destinoId, usuario_id }).select('saldoBase').lean(),
    ]);

    const soma = movimentos
        .filter((m) => !excluidos.has(m.id))
        .reduce((total, m) => total + (overrides.has(m.id) ? overrides.get(m.id) : m.valor), 0);
    return sanitizarValor(Number(destino?.saldoBase || 0) + soma + Number(ajustes.extras || 0));
};

/**
 * RP-11: materializa `saldoBase + Σ arquivo + Σ ledger` no destino. Custo de mutação, nunca de
 * leitura. Quem chama já garantiu, por `projetarSaldoDestino`, que o saldo não fica negativo.
 *
 * Ativo congelado (RP-12) não é tocado: o vínculo fica no ledger e volta a contar quando o
 * interruptor for desligado.
 * @returns {Promise<number|null>} novo saldo, ou null se nada foi gravado
 */
const recalcularSaldoDestino = async (usuario_id, destinoTipo, destinoId) => {
    if (!destinoTipoEhValido(destinoTipo) || !destinoId) return null;
    if (destinoTipo === 'ativo' && configInvestimentos.INVESTIMENTOS_CONGELADOS) return null;

    const [destino, movimentos] = await Promise.all([
        modeloDoDestino(destinoTipo).findOne({ _id: destinoId, usuario_id }),
        movimentosVinculados(usuario_id, destinoId),
    ]);
    if (!destino) return null;

    const saldo = sanitizarValor(Number(destino.saldoBase || 0) + movimentos.reduce((s, m) => s + m.valor, 0));
    if (destinoTipo === 'cofrinho') {
        destino.valorAtual = saldo;
    } else {
        destino.valor = saldo;
        // As parcelas mudaram, logo a curva também: invalida a guarda de frescor (RR-7).
        destino.rendimentoAtualizadoEm = null;
    }
    await destino.save();
    return saldo;
};

/**
 * Parcelas datadas de todos os destinos de uma ou mais pessoas, em uma varredura só: entrada do motor de
 * rendimento (RR-2/RR-5).
 * @returns {Promise<Map<string, Array<{ data: Date, valor: number }>>>} em ordem cronológica
 */
const coletarParcelasPorDestino = async (donos) => {
    const porDestino = new Map();
    for (const { destinoId, data, valor } of await movimentosVinculados(donos)) {
        if (!porDestino.has(destinoId)) porDestino.set(destinoId, []);
        porDestino.get(destinoId).push({ data, valor });
    }
    for (const lista of porDestino.values()) lista.sort((a, b) => a.data - b.data);
    return porDestino;
};

const erroHttp = (status, mensagem) => Object.assign(new Error(mensagem), { status });

/**
 * Valida os campos de um destino a criar (RW-6), sem criar nada.
 * @throws erro com `.status` 400
 */
const validarNovoDestino = (nd) => {
    if (!destinoTipoEhValido(nd.destinoTipo)) throw erroHttp(400, 'destinoTipo invalido para novoDestino.');
    if (nd.destinoTipo === 'cofrinho') {
        if (!stringObrigatoria(nd.nome, 100)) throw erroHttp(400, 'Nome do cofrinho e obrigatorio.');
        const valorMeta = Number(nd.valorMeta);
        if (!Number.isFinite(valorMeta) || valorMeta < 1) throw erroHttp(400, 'Valor da meta deve ser pelo menos 1.');
        if (nd.cor != null && !corHexEhValida(nd.cor)) throw erroHttp(400, 'Cor deve ser um hex valido (#rrggbb).');
        if (!prazoEhValido(nd.prazo)) throw erroHttp(400, 'Prazo deve estar no formato YYYY-MM ou ser nulo.');
        return;
    }
    if (!tipoInvestimentoEhValido(nd.tipo)) throw erroHttp(400, 'Tipo de ativo invalido.');
    if (!stringObrigatoria(nd.nome, 120)) throw erroHttp(400, 'Nome do ativo e obrigatorio.');
};

/**
 * Resolve o destino de um lançamento de investimento (RW-1/RW-6): cria o que vier em
 * `novoDestino` ou confere existência e dono do `investimentoRef`.
 * @returns {Promise<{ destinoTipo: string, destinoId: string }>}
 * @throws erro com `.status` 400 ou 404
 */
const resolverDestinoInvestimento = async (usuario_id, competencia, { investimentoRef, novoDestino } = {}) => {
    if (novoDestino && typeof novoDestino === 'object') {
        validarNovoDestino(novoDestino);
        const nome = String(novoDestino.nome).trim();
        if (novoDestino.destinoTipo === 'cofrinho') {
            const cofrinho = await Goal.create({
                usuario_id,
                nome,
                valorMeta: Number(novoDestino.valorMeta),
                ...(novoDestino.icone ? { icone: novoDestino.icone } : {}),
                ...(novoDestino.cor ? { cor: novoDestino.cor } : {}),
                ...(novoDestino.prazo ? { prazo: novoDestino.prazo } : {}),
                valorAtual: 0,
                saldoBase: 0,
            });
            return { destinoTipo: 'cofrinho', destinoId: String(cofrinho._id) };
        }
        const ativo = await Investment.create({
            usuario_id,
            tipo: novoDestino.tipo,
            nome,
            taxa: novoDestino.taxa != null ? String(novoDestino.taxa) : '',
            valor: 0,
            saldoBase: 0,
            rendimento: 0,
            mesInicio: competencia,
        });
        return { destinoTipo: 'ativo', destinoId: String(ativo._id) };
    }

    if (!refInvestimentoEhValida(investimentoRef)) {
        throw erroHttp(400, 'Transacao de investimento exige um destino valido.');
    }
    const { destinoTipo, destinoId } = investimentoRef;
    const destino = await modeloDoDestino(destinoTipo).findOne({ _id: destinoId, usuario_id, ativo: true });
    if (!destino) {
        throw erroHttp(404, `${destinoTipo === 'cofrinho' ? 'Cofrinho' : 'Ativo'} de destino nao encontrado.`);
    }
    return { destinoTipo, destinoId: String(destinoId) };
};

module.exports = {
    VISIVEL,
    extrairInvestimentoRef,
    serializarLancamento,
    montarLancamento,
    filtroDaLeitura,
    lancamentosDoMes,
    resumoDoMes,
    obterLimites,
    projetarSaldoDestino,
    recalcularSaldoDestino,
    coletarParcelasPorDestino,
    validarNovoDestino,
    resolverDestinoInvestimento,
};
