// Controller: investmentController
// Responsabilidade: CRUD de investimentos da carteira do usuário.
//   Cada item representa um ativo (CDB, LCI, Ações etc.) com valor aportado e rendimento.
// Depende de: Investment model, validators, connectDB

'use strict';

const Investment = require('../models/Investment');
const User       = require('../models/User');
const connectDB  = require('../config/database');
const {
    tipoInvestimentoEhValido,
    competenciaEhValida,
    valorNaoNegativo,
    valorPositivo,
    stringObrigatoria,
    sanitizarValor,
    percentualSugestaoValido,
    sugestaoMensal,
} = require('../utils/validators');

// Roteamento de aportes (§3.3 / §6.1): o ativo não muta `valor` diretamente.
// Cada aporte vira uma transação `despesa` vinculada no fluxo de caixa (Wallet) e o
// `valor` do ativo é derivado dessas transações via recalcularSaldoDestino (RI-1/RI-2).
const {
    obterOuCriarWallet,
    adicionarTransacaoNaWallet,
    atualizarResumo,
    sincronizarCarteirasEmCadeia,
    recalcularSaldoDestino,
} = require('./walletController')._helpers;

/** Defaults de configInvestimento (espelha o schema do User). */
const CONFIG_PADRAO = { rendaMensal: 0, percentualSugestao: 0.10 };

/**
 * Competência "YYYY-MM" do mês corrente (padrão usado em todo o backend).
 * @returns {string}
 */
const competenciaHoje = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

// ─────────────────────────────────────────────────────────────
// HELPERS PRIVADOS
// ─────────────────────────────────────────────────────────────

/**
 * Garante que o investimento existe, está ativo e pertence ao usuário autenticado.
 * Lança um objeto { status, erro } se a verificação falhar.
 *
 * @param {string} id          - _id do documento
 * @param {string} usuario_id  - ID do usuário autenticado
 * @returns {Promise<import('../models/Investment')>}
 */
const obterInvestimentoDoUsuario = async (id, usuario_id) => {
    const inv = await Investment.findOne({ _id: id, usuario_id, ativo: true });
    if (!inv) throw { status: 404, erro: 'Investimento não encontrado.' };
    return inv;
};

/**
 * Serializa um documento Investment para a resposta da API.
 * @param {object} doc - documento Mongoose
 * @returns {object}
 */
const serializar = (doc) => {
    const obj = doc.toObject();
    return {
        id:         obj._id,
        tipo:       obj.tipo,
        nome:       obj.nome,
        taxa:       obj.taxa,
        valor:      obj.valor,
        rendimento: obj.rendimento,
        mesInicio:  obj.mesInicio,
        criadoEm:   obj.createdAt,
        atualizadoEm: obj.updatedAt,
    };
};

// ─────────────────────────────────────────────────────────────
// CONTROLLERS EXPORTADOS
// ─────────────────────────────────────────────────────────────

module.exports = {

    /**
     * GET /api/investments
     * Lista todos os investimentos ativos do usuário autenticado.
     * Retorna também um resumo (total aportado, rendimento total).
     */
    async listar(req, res) {
        try {
            await connectDB();
            const usuario_id = req.usuarioId;

            const investimentos = await Investment.find({ usuario_id, ativo: true }).sort({ createdAt: -1 });

            const totalAportado   = investimentos.reduce((s, i) => s + i.valor, 0);
            const totalRendimento = investimentos.reduce((s, i) => s + i.rendimento, 0);

            return res.status(200).json({
                investimentos: investimentos.map(serializar),
                resumo: {
                    totalAportado:   sanitizarValor(totalAportado),
                    totalRendimento: sanitizarValor(totalRendimento),
                    patrimonio:      sanitizarValor(totalAportado + totalRendimento),
                    quantidade:      investimentos.length,
                },
            });
        } catch (err) {
            if (err.status) return res.status(err.status).json({ erro: err.erro });
            return res.status(500).json({ erro: 'Erro ao listar investimentos.' });
        }
    },

    /**
     * POST /api/investments
     * Cria um novo investimento para o usuário autenticado.
     *
     * Body: { tipo, nome, taxa?, valor, rendimento?, mesInicio }
     */
    async criar(req, res) {
        try {
            await connectDB();
            const usuario_id = req.usuarioId;
            const { tipo, nome, taxa = '', valor, rendimento = 0, mesInicio } = req.body;

            // ── Validações de negócio ─────────────────────────────
            if (!tipoInvestimentoEhValido(tipo))
                return res.status(400).json({ erro: 'Tipo de ativo inválido.' });

            if (!stringObrigatoria(nome, 120))
                return res.status(400).json({ erro: 'Nome é obrigatório (máx. 120 caracteres).' });

            if (!valorNaoNegativo(valor))
                return res.status(400).json({ erro: 'Valor deve ser um número maior ou igual a zero.' });

            if (!valorNaoNegativo(rendimento))
                return res.status(400).json({ erro: 'Rendimento não pode ser negativo.' });

            if (!competenciaEhValida(mesInicio))
                return res.status(400).json({ erro: 'Mês de início inválido. Use o formato YYYY-MM.' });
            // ─────────────────────────────────────────────────────

            // RI-6: `valor` é projeção derivada (`saldoBase + Σ aportes vinculados`). O valor
            // informado na criação é saldo pré-existente — ainda não há transação vinculada —
            // então precisa entrar como `saldoBase`. Sem isso o primeiro
            // `recalcularSaldoDestino` (disparado pelo primeiro aporte) reprojetaria
            // `valor = 0 + Σ` e apagaria silenciosamente o valor inicial.
            const valorInicial = sanitizarValor(valor);

            const novo = await Investment.create({
                usuario_id,
                tipo,
                nome:       String(nome).trim(),
                taxa:       String(taxa).trim().slice(0, 60),
                valor:      valorInicial,
                saldoBase:  valorInicial,
                rendimento: sanitizarValor(rendimento),
                mesInicio,
            });

            return res.status(201).json({
                mensagem: 'Investimento registrado com sucesso.',
                investimento: serializar(novo),
            });
        } catch (err) {
            if (err.name === 'ValidationError') {
                const msgs = Object.values(err.errors).map((e) => e.message).join(' ');
                return res.status(400).json({ erro: msgs });
            }
            return res.status(500).json({ erro: 'Erro ao criar investimento.' });
        }
    },

    /**
     * PATCH /api/investments/:id/aportar  (RI-1)
     * Registra um aporte no ativo. NÃO muta `valor` diretamente: cria uma transação
     * `despesa` vinculada (categoria 'Investimentos', investimentoRef → este ativo) no
     * fluxo de caixa e deriva o novo `valor` via recalcularSaldoDestino (RI-2).
     *
     * Body: { valor: number > 0, competencia?: "YYYY-MM" }
     */
    async aportar(req, res) {
        try {
            await connectDB();
            const usuario_id = req.usuarioId;
            const { id } = req.params;
            const { valor, competencia } = req.body;

            // Aporte é sempre uma entrada positiva (resgate de ativo está fora de escopo).
            if (!valorPositivo(valor))
                return res.status(400).json({ erro: 'Informe um valor de aporte maior que zero.' });

            const comp = competencia !== undefined ? competencia : competenciaHoje();
            if (!competenciaEhValida(comp))
                return res.status(400).json({ erro: 'Competência inválida. Use o formato YYYY-MM.' });

            // Garante existência + ownership do ativo (ativo = true).
            const inv = await obterInvestimentoDoUsuario(id, usuario_id);

            const valorAporte = sanitizarValor(valor);

            // Cria a transação de despesa vinculada ao ativo (a transação é a fonte da verdade).
            const wallet = await obterOuCriarWallet(usuario_id, comp);
            adicionarTransacaoNaWallet(wallet, {
                tipo:      'despesa',
                categoria: 'Investimentos',
                valor:     valorAporte,
                descricao: `Aporte em ${inv.nome}`,
                investimentoRef: { destinoTipo: 'ativo', destinoId: String(inv._id) },
            });

            atualizarResumo(wallet);
            await wallet.save();
            await sincronizarCarteirasEmCadeia(usuario_id);

            // RI-2: reprojetar o `valor` do ativo a partir do ledger.
            await recalcularSaldoDestino(usuario_id, 'ativo', String(inv._id));

            // Recarrega o documento com o valor materializado.
            const atualizado = await obterInvestimentoDoUsuario(id, usuario_id);

            return res.status(200).json({
                mensagem: 'Aporte registrado com sucesso.',
                investimento: serializar(atualizado),
            });
        } catch (err) {
            if (err.status) return res.status(err.status).json({ erro: err.erro });
            return res.status(500).json({ erro: 'Erro ao registrar aporte.' });
        }
    },

    /**
     * GET /api/investments/config  (RM-1)
     * Retorna a config de investimento do PRÓPRIO usuário (isolada por usuario_id):
     * { rendaMensal, percentualSugestao, sugestaoMensal }. sugestaoMensal é DERIVADO.
     * Sem config → defaults (rendaMensal 0, percentualSugestao 0.10, sugestaoMensal 0).
     */
    async obterConfig(req, res) {
        try {
            await connectDB();
            const usuario_id = req.usuarioId;

            const user = await User.findById(usuario_id).select('configInvestimento').lean();
            const cfg = (user && user.configInvestimento) || {};

            const rendaMensal = valorNaoNegativo(cfg.rendaMensal) ? Number(cfg.rendaMensal) : CONFIG_PADRAO.rendaMensal;
            const percentualSugestao = percentualSugestaoValido(cfg.percentualSugestao)
                ? Number(cfg.percentualSugestao)
                : CONFIG_PADRAO.percentualSugestao;

            return res.status(200).json({
                rendaMensal,
                percentualSugestao,
                sugestaoMensal: sugestaoMensal(rendaMensal, percentualSugestao),
            });
        } catch (err) {
            return res.status(500).json({ erro: 'Erro ao obter configuração de investimento.' });
        }
    },

    /**
     * PUT /api/investments/config  (RM-2)
     * Salva rendaMensal/percentualSugestao em User.configInvestimento.
     * Invariantes reforçados no controller (testes chamam direto, sem middleware):
     *   rendaMensal ≥ 0 e percentualSugestao em (0, 1] → senão 400.
     * PATCH parcial: campos ausentes preservam o valor atual (ou default).
     *
     * Body: { rendaMensal?, percentualSugestao? }
     */
    async atualizarConfig(req, res) {
        try {
            await connectDB();
            const usuario_id = req.usuarioId;
            const { rendaMensal, percentualSugestao } = req.body;

            if (rendaMensal !== undefined && !valorNaoNegativo(rendaMensal))
                return res.status(400).json({ erro: 'rendaMensal não pode ser negativa.' });

            if (percentualSugestao !== undefined && !percentualSugestaoValido(percentualSugestao))
                return res.status(400).json({ erro: 'percentualSugestao deve estar em (0, 1].' });

            const user = await User.findById(usuario_id).select('configInvestimento');
            if (!user) return res.status(404).json({ erro: 'Usuário não encontrado.' });

            const atual = user.configInvestimento || {};
            const novaRenda = rendaMensal !== undefined
                ? sanitizarValor(rendaMensal)
                : (valorNaoNegativo(atual.rendaMensal) ? Number(atual.rendaMensal) : CONFIG_PADRAO.rendaMensal);
            const novoPct = percentualSugestao !== undefined
                ? Number(percentualSugestao)
                : (percentualSugestaoValido(atual.percentualSugestao) ? Number(atual.percentualSugestao) : CONFIG_PADRAO.percentualSugestao);

            user.configInvestimento = { rendaMensal: novaRenda, percentualSugestao: novoPct };
            // `configInvestimento` é um nested path tipado; atribuir o objeto inteiro nem sempre
            // é detectado pelo Mongoose no save() — sem markModified a escrita pode virar no-op
            // (a resposta do PUT mostra o valor calculado em memória, mas um GET seguinte lê o
            // default e a meta aparece como R$ 0 no Dashboard). markModified garante a persistência.
            user.markModified('configInvestimento');
            await user.save();

            return res.status(200).json({
                mensagem: 'Configuração de investimento atualizada com sucesso.',
                rendaMensal: novaRenda,
                percentualSugestao: novoPct,
                sugestaoMensal: sugestaoMensal(novaRenda, novoPct),
            });
        } catch (err) {
            if (err.name === 'ValidationError') {
                const msgs = Object.values(err.errors).map((e) => e.message).join(' ');
                return res.status(400).json({ erro: msgs });
            }
            return res.status(500).json({ erro: 'Erro ao salvar configuração de investimento.' });
        }
    },

    /**
     * PUT /api/investments/:id
     * Atualiza os campos editáveis de um investimento existente do usuário.
     *
     * Body: { tipo?, nome?, taxa?, valor?, rendimento?, mesInicio? }
     */
    async atualizar(req, res) {
        try {
            await connectDB();
            const usuario_id = req.usuarioId;
            const { id } = req.params;

            const { tipo, nome, taxa, valor, rendimento, mesInicio } = req.body;

            // RI-3: `valor` é campo derivado (saldoBase + Σ aportes vinculados).
            // Não pode ser alterado diretamente — use PATCH /:id/aportar.
            if (valor !== undefined)
                return res.status(400).json({
                    erro: 'O valor do ativo é derivado dos aportes e não pode ser alterado diretamente. Use um aporte.',
                });

            const inv = await obterInvestimentoDoUsuario(id, usuario_id);

            // Aplica somente os campos enviados — partial update
            if (tipo !== undefined) {
                if (!tipoInvestimentoEhValido(tipo))
                    return res.status(400).json({ erro: 'Tipo de ativo inválido.' });
                inv.tipo = tipo;
            }

            if (nome !== undefined) {
                if (!stringObrigatoria(nome, 120))
                    return res.status(400).json({ erro: 'Nome inválido.' });
                inv.nome = String(nome).trim();
            }

            if (taxa !== undefined) {
                inv.taxa = String(taxa).trim().slice(0, 60);
            }

            if (rendimento !== undefined) {
                if (!valorNaoNegativo(rendimento))
                    return res.status(400).json({ erro: 'Rendimento deve ser ≥ 0.' });
                inv.rendimento = sanitizarValor(rendimento);
            }

            if (mesInicio !== undefined) {
                if (!competenciaEhValida(mesInicio))
                    return res.status(400).json({ erro: 'Mês de início inválido. Use YYYY-MM.' });
                inv.mesInicio = mesInicio;
            }

            await inv.save();

            return res.status(200).json({
                mensagem: 'Investimento atualizado com sucesso.',
                investimento: serializar(inv),
            });
        } catch (err) {
            if (err.status) return res.status(err.status).json({ erro: err.erro });
            if (err.name === 'ValidationError') {
                const msgs = Object.values(err.errors).map((e) => e.message).join(' ');
                return res.status(400).json({ erro: msgs });
            }
            return res.status(500).json({ erro: 'Erro ao atualizar investimento.' });
        }
    },

    /**
     * DELETE /api/investments/:id
     * Soft-delete: marca o investimento como inativo em vez de apagar do banco,
     * preservando o histórico para fins de auditoria e relatórios futuros.
     */
    async remover(req, res) {
        try {
            await connectDB();
            const usuario_id = req.usuarioId;
            const { id } = req.params;

            const inv = await obterInvestimentoDoUsuario(id, usuario_id);

            inv.ativo = false;
            await inv.save();

            return res.status(200).json({ mensagem: 'Investimento removido com sucesso.' });
        } catch (err) {
            if (err.status) return res.status(err.status).json({ erro: err.erro });
            return res.status(500).json({ erro: 'Erro ao remover investimento.' });
        }
    },
};
