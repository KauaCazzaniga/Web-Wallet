// Controller: walletController
// Responsabilidade: fluxo de caixa mensal sobre a coleção `lancamentos`. As rotas e os formatos
//   são os de antes; o armazenamento em `wallets` virou arquivo somente leitura (RP-0).
// Depende de: models Lancamento/Orcamento, services/ledgerService, utils/lancamentos

'use strict';

const Lancamento = require('../models/Lancamento');
const Orcamento = require('../models/Orcamento');
const connectDB = require('../config/database');
const ledger = require('../services/ledgerService');
const { competenciaEhValida, movimentoCoerente, refInvestimentoEhValida, sanitizarValor } = require('../utils/validators');
const { categoriaDoApp } = require('../utils/categoriasPluggy');
const {
    CATEGORIA_INVESTIMENTOS,
    calcularResumo,
    competenciaDe,
    contribuicao,
    dataDoDia,
    diaCivil,
    resolverEdicaoDeTipo,
    tipoDaDirecao,
} = require('../utils/lancamentos');
const { membrosDe } = require('../utils/escopo');

const { VISIVEL, extrairInvestimentoRef, serializarLancamento } = ledger;

/** Extrato do mês na forma que o frontend consome. Os limites são sempre os da casa (EC-6). */
const montarExtrato = async (membros, competencia, filtro) => {
    const [lancamentos, limites] = await Promise.all([
        ledger.lancamentosDoMes(membros, competencia, filtro),
        ledger.obterLimites(membros, competencia),
    ]);
    return {
        competencia,
        resumo: calcularResumo(lancamentos),
        transacoes: lancamentos.map(serializarLancamento),
        limites,
        limites_gastos: limites,
    };
};

const limitesParaLista = (limites) =>
    Object.entries(limites).map(([categoria, valor]) => ({ categoria, valor: Number(valor) }));

/**
 * Confere, sem gravar nem criar nada, se um lançamento respeita o roteamento de aportes.
 * @returns {string|null} mensagem de erro, ou null
 */
const erroDeRoteamento = ({ tipo, categoria, investimentoRef, novoDestino }) => {
    const temDestino = Boolean(investimentoRef || novoDestino);
    if (categoria !== CATEGORIA_INVESTIMENTOS) {
        return temDestino ? 'investimentoRef so e permitido na categoria Investimentos.' : null;
    }
    // RW-1: exige destino, existente ou a criar.
    if (novoDestino) {
        try {
            ledger.validarNovoDestino(novoDestino);
        } catch (erro) {
            return erro.message;
        }
    } else if (!refInvestimentoEhValida(investimentoRef)) {
        return 'Transacao de investimento exige um destino valido.';
    }
    // RW-2: conferido antes de criar o destino, para não deixar um órfão.
    return movimentoCoerente((novoDestino || investimentoRef).destinoTipo, tipo)
        ? null
        : 'Movimento incoerente com o tipo de destino.';
};

const chaveDoDestino = (ref) => `${ref.destinoTipo}:${ref.destinoId}`;

/** RW-4: confere se um saque novo cabe no saldo de cada destino. */
const algumSaldoNegativo = async (usuario_id, lancamentos) => {
    const extras = new Map();
    for (const { investimentoRef: ref, direcao, valor } of lancamentos) {
        if (!ref) continue;
        const atual = extras.get(chaveDoDestino(ref)) || { ref, soma: 0 };
        atual.soma += contribuicao({ direcao, valor });
        extras.set(chaveDoDestino(ref), atual);
    }
    for (const { ref, soma } of extras.values()) {
        if (soma >= 0) continue;
        const saldo = await ledger.projetarSaldoDestino(usuario_id, ref.destinoTipo, ref.destinoId, { extras: soma });
        if (saldo < 0) return true;
    }
    return false;
};

const recalcularDestinos = async (usuario_id, refs) => {
    const unicos = new Map(refs.filter(Boolean).map((ref) => [chaveDoDestino(ref), ref]));
    for (const ref of unicos.values()) {
        await ledger.recalcularSaldoDestino(usuario_id, ref.destinoTipo, ref.destinoId);
    }
};

/** Campos que mudaram de fato e a marca que cada um recebe quando a origem é o banco (RP-7). */
const aplicarEdicao = (lancamento, { tipo, direcao, categoria, valor, descricao, dia }) => {
    const daPluggy = lancamento.origem === 'pluggy';
    const marcar = (marca) => { if (daPluggy) lancamento[marca] = true; };

    if (tipo !== lancamento.tipo || direcao !== lancamento.direcao) {
        lancamento.tipo = tipo;
        lancamento.direcao = direcao;
        marcar('tipoEditado');
    }
    if (categoria.valor !== lancamento.categoria) {
        lancamento.categoria = categoria.valor;
        // Categoria ajustada por consequência do tipo não é escolha do usuário.
        if (categoria.escolhida) marcar('categoriaEditada');
    }
    if (valor !== undefined && valor !== lancamento.valor) {
        lancamento.valor = valor;
        marcar('valorEditado');
    }
    if (descricao !== undefined && descricao !== lancamento.descricao) {
        lancamento.descricao = descricao;
        marcar('descricaoEditada');
    }
    if (dia && dia !== diaCivil(lancamento.data_hora)) {
        lancamento.data_hora = dataDoDia(dia);
        lancamento.competencia = dia.slice(0, 7);
        marcar('dataEditada');
    }
};

module.exports = {
    async obterDashboard(req, res) {
        try {
            await connectDB();
            const filtro = await ledger.filtroDaLeitura(req);
            const meses = (await Lancamento.distinct('competencia', { ...filtro, ...VISIVEL })).sort();
            if (!meses.length) {
                return res.status(200).json({
                    competencia: 'Nenhum mes iniciado',
                    resumo: calcularResumo([]),
                    recentTransactions: [],
                    gastosPorCategoria: {},
                    limites: {},
                });
            }

            // Parcela pendente cria mês futuro: "atual" é o último até hoje.
            const mesAtual = competenciaDe(new Date());
            const competencia = meses.filter((m) => m <= mesAtual).pop() || meses[0];
            const extrato = await montarExtrato(membrosDe(req), competencia, filtro);

            const gastosPorCategoria = {};
            for (const { tipo, categoria, valor } of extrato.transacoes) {
                if (tipo !== 'despesa') continue;
                gastosPorCategoria[categoria] = sanitizarValor((gastosPorCategoria[categoria] || 0) + valor);
            }

            return res.status(200).json({
                competencia,
                resumo: extrato.resumo,
                recentTransactions: extrato.transacoes.slice(-5).reverse(),
                gastosPorCategoria,
                limites: extrato.limites,
            });
        } catch {
            return res.status(500).json({ erro: 'Erro ao processar dashboard.' });
        }
    },

    /** Fixa o orçamento do mês com os limites herdados. O mês em si não precisa mais existir. */
    async iniciarMes(req, res) {
        try {
            await connectDB();
            const { competencia } = req.body;
            const membros = membrosDe(req);
            if (!competenciaEhValida(competencia)) {
                return res.status(400).json({ erro: 'Competencia invalida.' });
            }

            const extrato = await montarExtrato(membros, competencia);
            if (extrato.transacoes.length) {
                return res.status(400).json({ erro: 'Este mes ja foi iniciado.' });
            }
            await Orcamento.create({ usuario_id: membros[0], competencia, limites: limitesParaLista(extrato.limites) });
            return res.status(201).json(extrato);
        } catch (error) {
            // Índice único (usuario_id + competencia)
            if (error.code === 11000) {
                return res.status(400).json({ erro: 'Este mes ja foi iniciado.' });
            }
            return res.status(500).json({ erro: 'Erro ao iniciar o mes.' });
        }
    },

    async adicionarTransacao(req, res) {
        try {
            await connectDB();
            const usuario_id = req.usuarioId;
            const { competencia, importadoViaPdf } = req.body;
            if (!competenciaEhValida(competencia)) {
                return res.status(400).json({ erro: 'Competencia invalida.' });
            }
            const erro = erroDeRoteamento(req.body);
            if (erro) return res.status(400).json({ erro });

            const destino = req.body.categoria === CATEGORIA_INVESTIMENTOS
                ? await ledger.resolverDestinoInvestimento(usuario_id, competencia, req.body)
                : null;
            const dados = ledger.montarLancamento(usuario_id, {
                ...req.body,
                origem: importadoViaPdf ? 'pdf' : 'manual',
                investimentoRef: destino,
            });
            if (await algumSaldoNegativo(usuario_id, [dados])) {
                return res.status(409).json({ erro: 'A retirada deixaria o saldo do destino negativo.' });
            }

            const lancamento = await Lancamento.create(dados);
            await recalcularDestinos(usuario_id, [destino]);

            return res.status(200).json({
                mensagem: 'Sucesso!',
                resumo: await ledger.resumoDoMes(membrosDe(req), competencia),
                transacao: serializarLancamento(lancamento),
            });
        } catch (error) {
            if (error.status) return res.status(error.status).json({ erro: error.message });
            return res.status(500).json({ erro: 'Erro ao registrar.' });
        }
    },

    /** PATCH parcial. `req.lancamento` vem de verifyTransactionEdit, que limita o que a outra pessoa muda. */
    async editarTransacao(req, res) {
        try {
            await connectDB();
            const { lancamento } = req;
            if (!lancamento || lancamento.deletadoEm || lancamento.ausenteDesde) {
                return res.status(404).json({ erro: 'Transacao nao encontrada.' });
            }

            // O destino vinculado é de quem lançou, que pode não ser quem edita (EC-4).
            const usuario_id = String(lancamento.usuario_id);
            const { valor, descricao, data_hora } = req.body;
            const dia = data_hora ? diaCivil(data_hora) : null;
            if (data_hora && !dia) return res.status(400).json({ erro: 'Data invalida.' });

            const { tipo, direcao, categoria } = resolverEdicaoDeTipo(lancamento, req.body, () =>
                categoriaDoApp(lancamento.bruto?.categoriaId, lancamento.bruto?.descricao || lancamento.descricao));
            const valorFinal = valor != null ? Number(valor) : lancamento.valor;

            // RW-2 e RW-4: o destino precisa aceitar o movimento e continuar com saldo.
            const ref = extrairInvestimentoRef(lancamento);
            if (ref) {
                if (!movimentoCoerente(ref.destinoTipo, tipoDaDirecao(direcao))) {
                    return res.status(400).json({ erro: 'Movimento incoerente com o tipo de destino.' });
                }
                const saldo = await ledger.projetarSaldoDestino(usuario_id, ref.destinoTipo, ref.destinoId, {
                    overrides: new Map([[String(lancamento._id), contribuicao({ direcao, valor: valorFinal })]]),
                });
                if (saldo < 0) return res.status(409).json({ erro: 'A edicao deixaria o saldo do destino negativo.' });
            }

            const competenciaAnterior = lancamento.competencia;
            aplicarEdicao(lancamento, {
                tipo,
                direcao,
                categoria: { valor: categoria, escolhida: categoria === req.body.categoria },
                valor: valorFinal,
                descricao,
                dia,
            });
            await lancamento.save();
            await recalcularDestinos(usuario_id, [ref]);

            return res.status(200).json({
                mensagem: 'Transacao atualizada!',
                resumo: await ledger.resumoDoMes(membrosDe(req), lancamento.competencia),
                transacao: serializarLancamento(lancamento),
                ...(lancamento.competencia !== competenciaAnterior ? { competencia: lancamento.competencia } : {}),
            });
        } catch {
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

            // O lote inteiro é conferido antes de criar qualquer destino.
            for (const transacao of transacoes) {
                if (!competenciaEhValida(transacao?.competencia)) {
                    return res.status(400).json({ erro: 'Competencia invalida na importacao.' });
                }
                const erro = erroDeRoteamento(transacao);
                if (erro) return res.status(400).json({ erro });
            }

            const lancamentos = [];
            for (const transacao of transacoes) {
                const destino = transacao.categoria === CATEGORIA_INVESTIMENTOS
                    ? await ledger.resolverDestinoInvestimento(usuario_id, transacao.competencia, transacao)
                    : null;
                lancamentos.push(ledger.montarLancamento(usuario_id, { ...transacao, origem: 'pdf', investimentoRef: destino }));
            }
            if (await algumSaldoNegativo(usuario_id, lancamentos)) {
                return res.status(409).json({ erro: 'A importacao deixaria o saldo de um destino negativo.' });
            }

            const criados = await Lancamento.insertMany(lancamentos);
            await recalcularDestinos(usuario_id, lancamentos.map((l) => l.investimentoRef));

            return res.status(201).json({
                mensagem: 'Transacoes importadas com sucesso.',
                transacoes: criados.map(serializarLancamento),
            });
        } catch (error) {
            if (error.status) return res.status(error.status).json({ erro: error.message });
            return res.status(500).json({ erro: 'Erro ao importar transacoes.' });
        }
    },

    async obterExtrato(req, res) {
        try {
            await connectDB();
            const { competencia } = req.params;
            if (!competenciaEhValida(competencia)) {
                return res.status(400).json({ erro: 'Competencia invalida.' });
            }
            return res.status(200).json(
                await montarExtrato(membrosDe(req), competencia, await ledger.filtroDaLeitura(req)),
            );
        } catch {
            return res.status(500).json({ erro: 'Erro ao buscar extrato.' });
        }
    },

    async deletarTransacao(req, res) {
        try {
            await connectDB();
            const usuario_id = req.usuarioId;
            const { lancamento } = req;
            if (lancamento.deletadoEm) {
                return res.status(200).json({
                    mensagem: 'Transacao ja removida.',
                    resumo: await ledger.resumoDoMes(membrosDe(req), lancamento.competencia),
                });
            }

            // RW-4: remover um depósito depois de haver saques pode deixar o destino negativo.
            const ref = extrairInvestimentoRef(lancamento);
            if (ref) {
                const saldo = await ledger.projetarSaldoDestino(usuario_id, ref.destinoTipo, ref.destinoId, {
                    excluirIds: [String(lancamento._id)],
                });
                if (saldo < 0) return res.status(409).json({ erro: 'A exclusao deixaria o saldo do destino negativo.' });
            }

            // Soft-delete: é o que impede a próxima sincronização de recriá-lo (RP-7).
            lancamento.deletadoEm = new Date();
            await lancamento.save();
            await recalcularDestinos(usuario_id, [ref]);

            return res.status(200).json({
                mensagem: 'Removido!',
                resumo: await ledger.resumoDoMes(membrosDe(req), lancamento.competencia),
            });
        } catch {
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

            const lancamentos = await ledger.lancamentosDoMes(usuario_id, competencia);
            if (!lancamentos.length) {
                return res.status(200).json({
                    mensagem: 'Nao havia transacoes para remover.', removidas: 0, resumo: calcularResumo([]),
                });
            }

            const ids = lancamentos.map((l) => String(l._id));
            const refs = new Map(lancamentos.map(extrairInvestimentoRef).filter(Boolean).map((r) => [chaveDoDestino(r), r]));
            for (const ref of refs.values()) {
                const saldo = await ledger.projetarSaldoDestino(usuario_id, ref.destinoTipo, ref.destinoId, { excluirIds: ids });
                if (saldo < 0) return res.status(409).json({ erro: 'A exclusao deixaria o saldo de um destino negativo.' });
            }

            await Lancamento.updateMany({ usuario_id, _id: { $in: ids } }, { $set: { deletadoEm: new Date() } });
            await recalcularDestinos(usuario_id, [...refs.values()]);

            return res.status(200).json({
                mensagem: 'Todas as transacoes foram removidas.',
                removidas: ids.length,
                resumo: calcularResumo([]),
            });
        } catch {
            return res.status(500).json({ erro: 'Erro ao deletar transacoes.' });
        }
    },

    /** Aporte líquido acumulado: transferências `Investimentos`, saída soma e entrada subtrai. */
    async totalInvestido(req, res) {
        try {
            await connectDB();
            const { ate } = req.query;
            const lancamentos = await Lancamento.find({
                ...(await ledger.filtroDaLeitura(req)),
                tipo: 'transferencia',
                categoria: CATEGORIA_INVESTIMENTOS,
                ...VISIVEL,
                ...(competenciaEhValida(ate) ? { competencia: { $lte: ate } } : {}),
            }).select('direcao valor').lean();
            return res.status(200).json({
                total: sanitizarValor(lancamentos.reduce((soma, l) => soma + contribuicao(l), 0)),
            });
        } catch {
            return res.status(500).json({ erro: 'Erro ao calcular total investido.' });
        }
    },

    async listarMeses(req, res) {
        try {
            await connectDB();
            const meses = await Lancamento.distinct('competencia', { ...(await ledger.filtroDaLeitura(req)), ...VISIVEL });
            return res.status(200).json({ meses: meses.sort().reverse() });
        } catch {
            return res.status(500).json({ erro: 'Erro ao listar meses.' });
        }
    },

    async definirLimites(req, res) {
        try {
            await connectDB();
            const { competencia } = req.params;
            const { limites } = req.body;
            const [responsavel] = membrosDe(req); // EC-6: um orçamento por casa
            if (!competenciaEhValida(competencia)) {
                return res.status(400).json({ erro: 'Competencia invalida.' });
            }

            await Orcamento.updateOne(
                { usuario_id: responsavel, competencia },
                { $set: { limites: limitesParaLista(limites) } },
                { upsert: true },
            );
            return res.status(200).json(limites);
        } catch {
            return res.status(500).json({ erro: 'Erro ao definir limites.' });
        }
    },
};
