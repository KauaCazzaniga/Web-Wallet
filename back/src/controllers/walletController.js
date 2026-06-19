const mongoose = require('mongoose');
const Wallet = require('../models/Wallet');
const Goal = require('../models/Goal');
const Investment = require('../models/Investment');
const connectDB = require('../config/database');
const {
    destinoTipoEhValido,
    movimentoCoerente,
    refInvestimentoEhValida,
    tipoInvestimentoEhValido,
    corHexEhValida,
    prazoEhValido,
    stringObrigatoria,
    sanitizarValor,
} = require('../utils/validators');

const atualizarResumo = (wallet) => {
    const transacoesAtivas = wallet.transacoes.filter((transacao) => !transacao.deletadoEm);

    wallet.resumo.total_receitas = transacoesAtivas
        .filter((transacao) => transacao.tipo === 'receita')
        .reduce((acc, transacao) => acc + transacao.valor, 0);

    wallet.resumo.total_despesas = transacoesAtivas
        .filter((transacao) => transacao.tipo === 'despesa')
        .reduce((acc, transacao) => acc + transacao.valor, 0);

    wallet.resumo.saldo_atual =
        wallet.resumo.saldo_inicial + wallet.resumo.total_receitas - wallet.resumo.total_despesas;
};

const normalizarLimites = (limites) => {
    if (!limites) return {};
    if (typeof limites.toJSON === 'function') return limites.toJSON();
    if (limites instanceof Map) return Object.fromEntries(limites.entries());
    return { ...limites };
};

const competenciaEhValida = (competencia) => /^\d{4}-\d{2}$/.test(String(competencia || ''));

const obterSnapshotResumo = (wallet) => ({
    saldo_inicial: Number(wallet?.resumo?.saldo_inicial || 0),
    total_receitas: Number(wallet?.resumo?.total_receitas || 0),
    total_despesas: Number(wallet?.resumo?.total_despesas || 0),
    saldo_atual: Number(wallet?.resumo?.saldo_atual || 0),
});

const resumoMudou = (antes, depois) =>
    antes.saldo_inicial !== depois.saldo_inicial ||
    antes.total_receitas !== depois.total_receitas ||
    antes.total_despesas !== depois.total_despesas ||
    antes.saldo_atual !== depois.saldo_atual;

const serializarWallet = (wallet) => {
    const walletObj = wallet.toObject({ flattenMaps: true });
    const transacoesVisiveis = wallet.transacoes
        .filter((transacao) => !transacao.deletadoEm)
        .map((transacao) => transacao.toObject());

    return {
        ...walletObj,
        transacoes: transacoesVisiveis,
        limites: normalizarLimites(wallet.limites_gastos),
        limites_gastos: normalizarLimites(wallet.limites_gastos),
    };
};

const obterCompetenciaAnterior = (competencia) => {
    const [ano, mes] = String(competencia).split('-').map(Number);
    const dataAnterior = new Date(ano, mes - 2, 1);
    return `${dataAnterior.getFullYear()}-${String(dataAnterior.getMonth() + 1).padStart(2, '0')}`;
};

const obterWalletAnteriorMaisRecente = (usuario_id, competencia) =>
    Wallet.findOne({ usuario_id, competencia: { $lt: competencia } })
        .sort({ competencia: -1 })
        .select('resumo limites_gastos')
        .lean();

const montarWalletInicial = async (usuario_id, competencia) => {
    const walletAnterior = await obterWalletAnteriorMaisRecente(usuario_id, competencia);
    const saldoTransferido = walletAnterior ? Number(walletAnterior.resumo?.saldo_atual || 0) : 0;

    return {
        usuario_id,
        competencia,
        resumo: {
            saldo_inicial: saldoTransferido,
            saldo_atual: saldoTransferido,
        },
        limites_gastos: normalizarLimites(walletAnterior?.limites_gastos),
    };
};

const montarExtratoVirtual = async (usuario_id, competencia) => {
    const walletInicial = await montarWalletInicial(usuario_id, competencia);
    const limites = normalizarLimites(walletInicial?.limites_gastos);
    const saldoInicial = Number(walletInicial?.resumo?.saldo_inicial || 0);

    return {
        competencia,
        resumo: {
            saldo_inicial: saldoInicial,
            total_receitas: 0,
            total_despesas: 0,
            saldo_atual: saldoInicial,
        },
        transacoes: [],
        limites,
        limites_gastos: limites,
    };
};

const sincronizarCarteirasEmCadeia = async (usuario_id) => {
    const wallets = await Wallet.find({ usuario_id }).sort({ competencia: 1 });
    let saldoAnterior = 0;

    for (const wallet of wallets) {
        const resumoAnterior = obterSnapshotResumo(wallet);

        wallet.resumo.saldo_inicial = saldoAnterior;
        atualizarResumo(wallet);

        const resumoAtual = obterSnapshotResumo(wallet);
        if (resumoMudou(resumoAnterior, resumoAtual)) {
            await wallet.save();
        }

        saldoAnterior = resumoAtual.saldo_atual;
    }
};

const obterOuCriarWallet = async (usuario_id, competencia) => {
    if (!competenciaEhValida(competencia)) {
        throw new Error('Competencia invalida.');
    }

    const existente = await Wallet.findOne({ usuario_id, competencia });
    if (existente) return existente;

    return Wallet.create(await montarWalletInicial(usuario_id, competencia));
};

const adicionarTransacaoNaWallet = (wallet, payload = {}) => {
    const novaTransacao = {
        data_hora: payload.data_hora || undefined,
        tipo: payload.tipo,
        categoria: payload.categoria,
        valor: Number(payload.valor),
        descricao: payload.descricao,
        tags: Array.isArray(payload.tags) ? payload.tags : [],
        importadoViaPdf: Boolean(payload.importadoViaPdf),
    };

    // Vínculo opcional com um destino de investimento (cofrinho/ativo).
    // Preservado quando informado; ausente = transação comum.
    if (payload.investimentoRef && payload.investimentoRef.destinoId) {
        novaTransacao.investimentoRef = {
            destinoTipo: payload.investimentoRef.destinoTipo,
            destinoId: payload.investimentoRef.destinoId,
        };
    }

    wallet.transacoes.push(novaTransacao);

    return wallet.transacoes[wallet.transacoes.length - 1];
};

/**
 * Extrai a referência de investimento de uma transação (subdoc Mongoose ou plain),
 * retornando { destinoTipo, destinoId } com destinoId como string, ou null se ausente.
 * @param {object} transacao
 * @returns {{ destinoTipo: string, destinoId: string } | null}
 */
const extrairInvestimentoRef = (transacao) => {
    const ref = transacao && transacao.investimentoRef;
    if (!ref || !ref.destinoId) return null;
    return {
        destinoTipo: ref.destinoTipo,
        destinoId: String(ref.destinoId),
    };
};

/**
 * Contribuição de uma transação ativa para o saldo do destino (§3.1):
 * despesa = dinheiro ENTRA no destino (+); receita = dinheiro SAI (saque) (−).
 * @param {{ tipo: string, valor: number }} transacao
 * @returns {number}
 */
const contribuicaoTransacao = (transacao) =>
    transacao.tipo === 'despesa' ? Number(transacao.valor) : -Number(transacao.valor);

/**
 * Recalcula o saldo derivado de um destino de investimento somando todas as
 * transações ATIVAS vinculadas, em todas as competências do usuário, e persiste
 * o resultado no agregado (Goal.valorAtual ou Investment.valor).
 *
 * É custo de MUTAÇÃO (full-scan das carteiras) — nunca chamar em rotas de leitura
 * (obterExtrato/listarMeses/totalInvestido), igual ao contrato do sincronizarCarteirasEmCadeia.
 *
 * Idempotente: deriva da soma do ledger, então rodar 2x produz o mesmo saldo.
 *
 * INVARIANTE (RG-3/RW-4): o novo saldo nunca deve ser persistido negativo. Quem
 * garante isso é a validação prévia nas mutações (RW-4 → 409 antes de salvar); este
 * helper assume que a soma resultante já é ≥ 0.
 *
 * @param {string} usuario_id
 * @param {'cofrinho'|'ativo'} destinoTipo
 * @param {string} destinoId
 * @returns {Promise<number>} novo saldo (saldoBase + Σ contribuições), aplicado e salvo
 */
const recalcularSaldoDestino = async (usuario_id, destinoTipo, destinoId) => {
    if (!destinoTipoEhValido(destinoTipo) || !destinoId) return 0;

    const wallets = await Wallet.find({ usuario_id });

    let somaContribuicoes = 0;
    for (const wallet of wallets) {
        for (const transacao of wallet.transacoes) {
            if (transacao.deletadoEm) continue;
            const ref = extrairInvestimentoRef(transacao);
            if (!ref || ref.destinoId !== String(destinoId)) continue;
            somaContribuicoes += contribuicaoTransacao(transacao);
        }
    }

    if (destinoTipo === 'cofrinho') {
        const cofrinho = await Goal.findOne({ _id: destinoId, usuario_id });
        if (!cofrinho) return 0;
        const novoSaldo = sanitizarValor(Number(cofrinho.saldoBase || 0) + somaContribuicoes);
        cofrinho.valorAtual = novoSaldo;
        await cofrinho.save();
        return novoSaldo;
    }

    const ativo = await Investment.findOne({ _id: destinoId, usuario_id });
    if (!ativo) return 0;
    const novoSaldo = sanitizarValor(Number(ativo.saldoBase || 0) + somaContribuicoes);
    ativo.valor = novoSaldo;
    await ativo.save();
    return novoSaldo;
};

/**
 * Calcula o saldo derivado que um destino TERIA, dado o ledger atual mais um
 * conjunto de "overrides" de transações (id → contribuição substituta) e exclusões.
 * Usado para validar RW-4 (saldo não pode ficar negativo) ANTES de persistir.
 *
 * @param {string} usuario_id
 * @param {'cofrinho'|'ativo'} destinoTipo
 * @param {string} destinoId
 * @param {{ excluirIds?: string[], overrides?: Map<string, number>, extras?: number }} [ajustes]
 * @returns {Promise<number>} saldo projetado (saldoBase + Σ ajustada)
 */
const projetarSaldoDestino = async (usuario_id, destinoTipo, destinoId, ajustes = {}) => {
    const excluirIds = new Set((ajustes.excluirIds || []).map(String));
    const overrides = ajustes.overrides || new Map();
    const extras = Number(ajustes.extras || 0);

    const wallets = await Wallet.find({ usuario_id });
    let soma = 0;
    for (const wallet of wallets) {
        for (const transacao of wallet.transacoes) {
            if (transacao.deletadoEm) continue;
            const ref = extrairInvestimentoRef(transacao);
            if (!ref || ref.destinoId !== String(destinoId)) continue;
            const txId = String(transacao._id);
            if (excluirIds.has(txId)) continue;
            if (overrides.has(txId)) {
                soma += overrides.get(txId);
            } else {
                soma += contribuicaoTransacao(transacao);
            }
        }
    }
    soma += extras;

    let saldoBase = 0;
    if (destinoTipo === 'cofrinho') {
        const cofrinho = await Goal.findOne({ _id: destinoId, usuario_id }).select('saldoBase').lean();
        saldoBase = Number(cofrinho?.saldoBase || 0);
    } else {
        const ativo = await Investment.findOne({ _id: destinoId, usuario_id }).select('saldoBase').lean();
        saldoBase = Number(ativo?.saldoBase || 0);
    }
    return sanitizarValor(saldoBase + soma);
};

/**
 * Resolve o destino de uma transação de investimento (RW-1/RW-6):
 * - Se vier `novoDestino`, cria o agregado (Goal/Investment) e devolve a ref.
 * - Se vier `investimentoRef`, valida estrutura + existência + ownership.
 * Lança Error com `.status` (400/404) em caso de invalidez.
 *
 * @param {string} usuario_id
 * @param {string} competencia  competência do aporte (mesInicio de ativo criado na hora)
 * @param {{ investimentoRef?: object, novoDestino?: object }} payload
 * @returns {Promise<{ destinoTipo: string, destinoId: string }>}
 */
const resolverDestinoInvestimento = async (usuario_id, competencia, payload = {}) => {
    const erro = (status, mensagem) => Object.assign(new Error(mensagem), { status });

    // RW-6: criar cofrinho/ativo na hora e vincular o _id resultante.
    if (payload.novoDestino && typeof payload.novoDestino === 'object') {
        const nd = payload.novoDestino;
        const destinoTipo = nd.destinoTipo;
        if (!destinoTipoEhValido(destinoTipo)) {
            throw erro(400, 'destinoTipo invalido para novoDestino.');
        }

        if (destinoTipo === 'cofrinho') {
            // Mesmas validações de criação de cofrinho (RG-6).
            if (!stringObrigatoria(nd.nome, 100)) throw erro(400, 'Nome do cofrinho e obrigatorio.');
            const valorMeta = Number(nd.valorMeta);
            if (!Number.isFinite(valorMeta) || valorMeta < 1) throw erro(400, 'Valor da meta deve ser pelo menos 1.');
            if (nd.cor != null && !corHexEhValida(nd.cor)) throw erro(400, 'Cor deve ser um hex valido (#rrggbb).');
            if (!prazoEhValido(nd.prazo)) throw erro(400, 'Prazo deve estar no formato YYYY-MM ou ser nulo.');

            const cofrinho = await Goal.create({
                usuario_id,
                nome: String(nd.nome).trim(),
                valorMeta,
                ...(nd.icone ? { icone: nd.icone } : {}),
                ...(nd.cor ? { cor: nd.cor } : {}),
                ...(nd.prazo ? { prazo: nd.prazo } : {}),
                valorAtual: 0,
                saldoBase: 0,
            });
            return { destinoTipo: 'cofrinho', destinoId: String(cofrinho._id) };
        }

        // Ativo: mesmas validações de criação de investimento.
        if (!tipoInvestimentoEhValido(nd.tipo)) throw erro(400, 'Tipo de ativo invalido.');
        if (!stringObrigatoria(nd.nome, 120)) throw erro(400, 'Nome do ativo e obrigatorio.');
        const ativo = await Investment.create({
            usuario_id,
            tipo: nd.tipo,
            nome: String(nd.nome).trim(),
            taxa: nd.taxa != null ? String(nd.taxa) : '',
            valor: 0,
            saldoBase: 0,
            rendimento: 0,
            mesInicio: competencia,
        });
        return { destinoTipo: 'ativo', destinoId: String(ativo._id) };
    }

    // RW-1: destino existente — validar estrutura + existência + ownership.
    const ref = payload.investimentoRef;
    if (!refInvestimentoEhValida(ref)) {
        throw erro(400, 'Transacao de investimento exige um destino valido.');
    }

    if (ref.destinoTipo === 'cofrinho') {
        const cofrinho = await Goal.findOne({ _id: ref.destinoId, usuario_id, ativo: true });
        if (!cofrinho) throw erro(404, 'Cofrinho de destino nao encontrado.');
    } else {
        const ativo = await Investment.findOne({ _id: ref.destinoId, usuario_id, ativo: true });
        if (!ativo) throw erro(404, 'Ativo de destino nao encontrado.');
    }

    return { destinoTipo: ref.destinoTipo, destinoId: String(ref.destinoId) };
};

module.exports = {
    // Helpers compartilhados — usados por subscriptionController
    _helpers: {
        obterOuCriarWallet,
        adicionarTransacaoNaWallet,
        atualizarResumo,
        sincronizarCarteirasEmCadeia,
        competenciaEhValida,
        // Roteamento de aportes (§6.1) — reutilizado por goal/investment controllers.
        recalcularSaldoDestino,
        resolverDestinoInvestimento,
        projetarSaldoDestino,
        extrairInvestimentoRef,
    },

    async obterDashboard(req, res) {
        try {
            await connectDB();
            const usuario_id = req.usuarioId;
            await sincronizarCarteirasEmCadeia(usuario_id);
            const wallet = await Wallet.findOne({ usuario_id }).sort({ competencia: -1 });

            if (!wallet) {
                return res.status(200).json({
                    competencia: 'Nenhum mes iniciado',
                    resumo: { saldo_atual: 0, total_receitas: 0, total_despesas: 0 },
                    recentTransactions: [],
                    gastosPorCategoria: {},
                    limites: {},
                });
            }

            const transacoesVisiveis = wallet.transacoes.filter((transacao) => !transacao.deletadoEm);
            const gastosPorCategoria = {};

            transacoesVisiveis.forEach((transacao) => {
                if (transacao.tipo === 'despesa') {
                    const categoria = transacao.categoria || 'Outros';
                    gastosPorCategoria[categoria] = (gastosPorCategoria[categoria] || 0) + transacao.valor;
                }
            });

            return res.status(200).json({
                competencia: wallet.competencia,
                resumo: wallet.resumo,
                recentTransactions: transacoesVisiveis.slice(-5).reverse(),
                gastosPorCategoria,
                limites: normalizarLimites(wallet.limites_gastos),
            });
        } catch (error) {
            return res.status(500).json({ erro: 'Erro ao processar dashboard.' });
        }
    },

    async iniciarMes(req, res) {
        try {
            await connectDB();
            const { competencia } = req.body;
            const usuario_id = req.usuarioId;

            if (!competenciaEhValida(competencia)) {
                return res.status(400).json({ erro: 'Competencia invalida.' });
            }

            const novaWallet = await Wallet.create(await montarWalletInicial(usuario_id, competencia));
            await sincronizarCarteirasEmCadeia(usuario_id);
            return res.status(201).json(serializarWallet(novaWallet));
        } catch (error) {
            // Código 11000: violação do índice único (usuario_id + competencia)
            if (error.code === 11000) {
                return res.status(400).json({ erro: 'Este mes ja foi iniciado.' });
            }
            return res.status(500).json({ erro: 'Erro ao iniciar o mes.' });
        }
    },

    async adicionarTransacao(req, res) {
        try {
            await connectDB();
            const { competencia, tipo, categoria, valor, descricao, tags, data_hora, importadoViaPdf, investimentoRef, novoDestino } = req.body;
            const usuario_id = req.usuarioId;

            if (!competenciaEhValida(competencia)) {
                return res.status(400).json({ erro: 'Competencia invalida.' });
            }

            // ── Roteamento de aporte (RW-1/RW-2/RW-6) ──
            let destino = null;
            if (categoria === 'Investimentos' || investimentoRef || novoDestino) {
                // RW-1: categoria Investimentos exige destino (existente ou criação na hora).
                if (categoria !== 'Investimentos') {
                    return res.status(400).json({ erro: 'investimentoRef so e permitido na categoria Investimentos.' });
                }
                try {
                    destino = await resolverDestinoInvestimento(usuario_id, competencia, { investimentoRef, novoDestino });
                } catch (err) {
                    return res.status(err.status || 400).json({ erro: err.message });
                }
                // RW-2: coerência tipo×movimento.
                if (!movimentoCoerente(destino.destinoTipo, tipo)) {
                    return res.status(400).json({ erro: 'Movimento incoerente com o tipo de destino.' });
                }
            }

            const wallet = await obterOuCriarWallet(usuario_id, competencia);
            const transacao = adicionarTransacaoNaWallet(wallet, {
                tipo,
                categoria,
                valor,
                descricao,
                tags,
                data_hora,
                importadoViaPdf,
                ...(destino ? { investimentoRef: destino } : {}),
            });

            atualizarResumo(wallet);
            await wallet.save();
            await sincronizarCarteirasEmCadeia(usuario_id);

            // RW-3: recalcular saldo derivado do destino após a mutação.
            if (destino) {
                await recalcularSaldoDestino(usuario_id, destino.destinoTipo, destino.destinoId);
            }

            return res.status(200).json({
                mensagem: 'Sucesso!',
                resumo: wallet.resumo,
                transacao: transacao.toObject(),
            });
        } catch (error) {
            return res.status(500).json({ erro: 'Erro ao registrar.' });
        }
    },

    async editarTransacao(req, res) {
        try {
            await connectDB();
            const usuario_id = req.usuarioId;

            // req.wallet é injetado por verifyTransactionOwnership (a carteira que contém a transação).
            const wallet = req.wallet;
            const { transacaoId } = req.params;
            const transacao = wallet.transacoes.id(transacaoId);

            if (!transacao || transacao.deletadoEm) {
                return res.status(404).json({ erro: 'Transacao nao encontrada.' });
            }

            const { tipo, categoria, valor, descricao, data_hora } = req.body;

            // RW-5: o vínculo de investimento é preservado em qualquer edição (inclusive ao
            // mover de mês). Editar `investimentoRef` direto não é suportado por este PATCH.
            const refOriginal = extrairInvestimentoRef(transacao);

            // PATCH parcial: mantém o valor atual quando o campo não foi enviado.
            const dadosFinais = {
                tipo: tipo ?? transacao.tipo,
                categoria: categoria ?? transacao.categoria,
                valor: valor != null ? Number(valor) : transacao.valor,
                descricao: descricao ?? transacao.descricao,
                data_hora: data_hora || transacao.data_hora,
                tags: Array.isArray(transacao.tags) ? [...transacao.tags] : [],
                importadoViaPdf: Boolean(transacao.importadoViaPdf),
                ...(refOriginal ? { investimentoRef: refOriginal } : {}),
            };

            // RW-4: se a transação é vinculada, a edição (de valor/tipo) não pode deixar o
            // saldo do destino negativo. Projeta o saldo com a contribuição substituta.
            if (refOriginal) {
                const overrides = new Map([
                    [String(transacaoId), contribuicaoTransacao({ tipo: dadosFinais.tipo, valor: dadosFinais.valor })],
                ]);
                const saldoProjetado = await projetarSaldoDestino(
                    usuario_id,
                    refOriginal.destinoTipo,
                    refOriginal.destinoId,
                    { overrides },
                );
                if (saldoProjetado < 0) {
                    return res.status(409).json({ erro: 'A edicao deixaria o saldo do destino negativo.' });
                }
            }

            // Competência derivada da data (slice na string YYYY-MM evita bug de fuso horário).
            const competenciaDestino = data_hora
                ? String(data_hora).slice(0, 7)
                : wallet.competencia;

            // ── Caso 1: a data continua no mesmo mês — atualização in-place ──
            if (competenciaDestino === wallet.competencia) {
                transacao.tipo = dadosFinais.tipo;
                transacao.categoria = dadosFinais.categoria;
                transacao.valor = dadosFinais.valor;
                transacao.descricao = dadosFinais.descricao;
                transacao.data_hora = dadosFinais.data_hora;

                atualizarResumo(wallet);
                await wallet.save();
                await sincronizarCarteirasEmCadeia(usuario_id);

                // RW-3: recalcula o saldo do destino vinculado após a mutação.
                if (refOriginal) {
                    await recalcularSaldoDestino(usuario_id, refOriginal.destinoTipo, refOriginal.destinoId);
                }

                return res.status(200).json({
                    mensagem: 'Transacao atualizada!',
                    resumo: wallet.resumo,
                    transacao: transacao.toObject(),
                });
            }

            // ── Caso 2: a nova data cai em outro mês — move para a carteira destino ──
            // Soft-delete na origem (mantém histórico/invariante) e recria na competência correta.
            // RW-5: o investimentoRef é preservado em dadosFinais → saldo do destino não muda.
            transacao.deletadoEm = new Date();
            atualizarResumo(wallet);
            await wallet.save();

            const walletDestino = await obterOuCriarWallet(usuario_id, competenciaDestino);
            const novaTransacao = adicionarTransacaoNaWallet(walletDestino, dadosFinais);
            atualizarResumo(walletDestino);
            await walletDestino.save();

            await sincronizarCarteirasEmCadeia(usuario_id);

            // RW-3: recalcula o saldo do destino (a soma é a mesma, mas mantém o contrato).
            if (refOriginal) {
                await recalcularSaldoDestino(usuario_id, refOriginal.destinoTipo, refOriginal.destinoId);
            }

            return res.status(200).json({
                mensagem: 'Transacao atualizada!',
                resumo: walletDestino.resumo,
                transacao: novaTransacao.toObject(),
                competencia: competenciaDestino,
            });
        } catch (error) {
            return res.status(500).json({ erro: 'Erro ao editar transacao.' });
        }
    },

    async importarTransacoes(req, res) {
        try {
            await connectDB();
            const usuario_id = req.usuarioId;
            const transacoes = Array.isArray(req.body?.transacoes) ? req.body.transacoes : [];

            if (!transacoes.length) {
                return res.status(400).json({ erro: 'Nenhuma transacao informada para importacao.' });
            }

            const walletsCache = new Map();
            const transacoesCriadas = [];
            // Destinos afetados (chave "tipo:id") para recálculo único após salvar.
            const destinosAfetados = new Map();

            for (const transacao of transacoes) {
                const competencia = String(transacao?.competencia || '').slice(0, 7);
                if (!/^\d{4}-\d{2}$/.test(competencia)) {
                    return res.status(400).json({ erro: 'Competencia invalida na importacao.' });
                }

                // ── Roteamento de aporte por item (RW-1/RW-2/RW-6) ──
                let destino = null;
                if (transacao.categoria === 'Investimentos' || transacao.investimentoRef || transacao.novoDestino) {
                    // RW-1: item de investimento exige destino.
                    if (transacao.categoria !== 'Investimentos') {
                        return res.status(400).json({ erro: 'investimentoRef so e permitido na categoria Investimentos.' });
                    }
                    try {
                        destino = await resolverDestinoInvestimento(usuario_id, competencia, {
                            investimentoRef: transacao.investimentoRef,
                            novoDestino: transacao.novoDestino,
                        });
                    } catch (err) {
                        return res.status(err.status || 400).json({ erro: err.message });
                    }
                    // RW-2: coerência tipo×movimento.
                    if (!movimentoCoerente(destino.destinoTipo, transacao.tipo)) {
                        return res.status(400).json({ erro: 'Movimento incoerente com o tipo de destino na importacao.' });
                    }
                    destinosAfetados.set(`${destino.destinoTipo}:${destino.destinoId}`, destino);
                }

                let wallet = walletsCache.get(competencia);
                if (!wallet) {
                    wallet = await obterOuCriarWallet(usuario_id, competencia);
                    walletsCache.set(competencia, wallet);
                }

                const criada = adicionarTransacaoNaWallet(wallet, {
                    ...transacao,
                    importadoViaPdf: true,
                    ...(destino ? { investimentoRef: destino } : {}),
                });

                transacoesCriadas.push({
                    ...criada.toObject(),
                    competencia,
                });
            }

            for (const wallet of walletsCache.values()) {
                atualizarResumo(wallet);
                await wallet.save();
            }

            await sincronizarCarteirasEmCadeia(usuario_id);

            // RW-3: recalcular cada destino afetado uma única vez após salvar.
            for (const destino of destinosAfetados.values()) {
                await recalcularSaldoDestino(usuario_id, destino.destinoTipo, destino.destinoId);
            }

            return res.status(201).json({
                mensagem: 'Transacoes importadas com sucesso.',
                transacoes: transacoesCriadas,
            });
        } catch (error) {
            return res.status(500).json({ erro: 'Erro ao importar transacoes.' });
        }
    },

    async obterExtrato(req, res) {
        try {
            await connectDB();
            const { competencia } = req.params;
            const usuario_id = req.usuarioId;

            if (!competenciaEhValida(competencia)) {
                return res.status(400).json({ erro: 'Competencia invalida.' });
            }

            // sincronizarCarteirasEmCadeia é chamada após cada mutação (add/delete/import),
            // portanto os saldos já estão corretos aqui — não é necessário sincronizar em leituras.
            const wallet = await Wallet.findOne({ usuario_id, competencia });
            if (!wallet) {
                return res.status(200).json(await montarExtratoVirtual(usuario_id, competencia));
            }

            return res.status(200).json(serializarWallet(wallet));
        } catch (error) {
            return res.status(500).json({ erro: 'Erro ao buscar extrato.' });
        }
    },

    async deletarTransacao(req, res) {
        try {
            await connectDB();
            const { transacaoId } = req.params;
            const usuario_id = req.usuarioId;

            // req.wallet é injetado pelo middleware verifyTransactionOwnership
            const wallet = req.wallet;
            const transacao = wallet.transacoes.id(transacaoId);

            if (transacao.deletadoEm) {
                return res.status(200).json({ mensagem: 'Transacao ja removida.', resumo: wallet.resumo });
            }

            // RW-4: excluir uma transação vinculada não pode deixar o saldo do destino
            // negativo (ex.: remover um depósito depois de já ter havido saques).
            const ref = extrairInvestimentoRef(transacao);
            if (ref) {
                const saldoProjetado = await projetarSaldoDestino(
                    usuario_id,
                    ref.destinoTipo,
                    ref.destinoId,
                    { excluirIds: [String(transacaoId)] },
                );
                if (saldoProjetado < 0) {
                    return res.status(409).json({ erro: 'A exclusao deixaria o saldo do destino negativo.' });
                }
            }

            transacao.deletadoEm = new Date();
            atualizarResumo(wallet);
            await wallet.save();
            await sincronizarCarteirasEmCadeia(usuario_id);

            // RW-3: recalcula o saldo do destino vinculado após o soft-delete.
            if (ref) {
                await recalcularSaldoDestino(usuario_id, ref.destinoTipo, ref.destinoId);
            }

            return res.status(200).json({ mensagem: 'Removido!', resumo: wallet.resumo });
        } catch (error) {
            return res.status(500).json({ erro: 'Erro ao deletar.' });
        }
    },

    async deletarTodasTransacoes(req, res) {
        try {
            await connectDB();
            const { competencia } = req.params;
            const usuario_id = req.usuarioId;

            if (!competenciaEhValida(competencia)) {
                return res.status(400).json({ erro: 'Competencia invalida.' });
            }

            const wallet = await Wallet.findOne({ usuario_id, competencia });
            if (!wallet) {
                return res.status(404).json({ erro: 'Nenhuma carteira encontrada para esta competencia.' });
            }

            const transacoesAtivas = wallet.transacoes.filter((transacao) => !transacao.deletadoEm);
            if (!transacoesAtivas.length) {
                return res.status(200).json({ mensagem: 'Nao havia transacoes para remover.', removidas: 0, resumo: wallet.resumo });
            }

            const agora = new Date();
            wallet.transacoes.forEach((transacao) => {
                if (!transacao.deletadoEm) {
                    transacao.deletadoEm = agora;
                }
            });

            atualizarResumo(wallet);
            await wallet.save();
            await sincronizarCarteirasEmCadeia(usuario_id);

            return res.status(200).json({
                mensagem: 'Todas as transacoes foram removidas.',
                removidas: transacoesAtivas.length,
                resumo: wallet.resumo,
            });
        } catch (error) {
            return res.status(500).json({ erro: 'Erro ao deletar transacoes.' });
        }
    },

    async totalInvestido(req, res) {
        try {
            await connectDB();
            const usuario_id = req.usuarioId;
            const { ate } = req.query; // "YYYY-MM" — soma apenas até este mês (inclusive)

            const matchStage = { usuario_id };
            if (ate && competenciaEhValida(ate)) {
                matchStage.competencia = { $lte: ate };
            }

            const [result] = await Wallet.aggregate([
                { $match: matchStage },
                { $unwind: '$transacoes' },
                {
                    $match: {
                        'transacoes.deletadoEm': { $exists: false },
                        'transacoes.tipo': 'despesa',
                        'transacoes.categoria': 'Investimentos',
                    },
                },
                { $group: { _id: null, total: { $sum: '$transacoes.valor' } } },
            ]);

            return res.status(200).json({ total: result?.total ?? 0 });
        } catch (error) {
            return res.status(500).json({ erro: 'Erro ao calcular total investido.' });
        }
    },

    async listarMeses(req, res) {
        try {
            await connectDB();
            const usuario_id = req.usuarioId;
            const wallets = await Wallet.find({ usuario_id })
                .sort({ competencia: -1 })
                .select('competencia transacoes.deletadoEm')
                .lean();
            const meses = wallets
                .filter((w) => w.transacoes.some((t) => !t.deletadoEm))
                .map((w) => w.competencia);
            return res.status(200).json({ meses });
        } catch (error) {
            return res.status(500).json({ erro: 'Erro ao listar meses.' });
        }
    },

    async definirLimites(req, res) {
        try {
            await connectDB();
            const { competencia } = req.params;
            const { limites } = req.body;
            const usuario_id = req.usuarioId;

            if (!competenciaEhValida(competencia)) {
                return res.status(400).json({ erro: 'Competencia invalida.' });
            }

            const wallet = await obterOuCriarWallet(usuario_id, competencia);
            wallet.limites_gastos = new Map(Object.entries(limites));
            wallet.markModified('limites_gastos');
            await wallet.save();

            return res.status(200).json(normalizarLimites(wallet.limites_gastos));
        } catch (error) {
            return res.status(500).json({ erro: 'Erro ao definir limites.' });
        }
    },
};
