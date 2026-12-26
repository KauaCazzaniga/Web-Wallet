// Middleware: resourceOwnership
// Responsabilidade: verificar quem pode excluir (só quem lançou) e quem pode editar o lançamento de
//   :transacaoId (quem lançou, por inteiro; a outra pessoa do espaço, só a categoria)
// Depende de: authMiddleware e resolverEspaco (req.usuarioId e req.espaco preenchidos antes)

const mongoose = require('mongoose');
const Lancamento = require('../models/Lancamento');
const connectDB = require('../config/database');
const { filtroDono, membrosDe } = require('../utils/escopo');

/**
 * Verifica que a transação referenciada em req.params.transacaoId existe e pertence ao
 * usuário autenticado (req.usuarioId). Em caso positivo, anexa req.lancamento para que o
 * controller reutilize o documento sem uma segunda consulta ao banco.
 *
 * @returns {void} chama next() ou responde 403/404
 */
const verifyTransactionOwnership = async (req, res, next) => {
    try {
        await connectDB();
        const { transacaoId } = req.params;
        const usuario_id = req.usuarioId;

        const lancamento = mongoose.isValidObjectId(transacaoId)
            ? await Lancamento.findOne({ _id: transacaoId, usuario_id })
            : null;

        if (!lancamento) {
            return res.status(403).json({ erro: 'Acesso negado.' });
        }

        req.lancamento = lancamento;
        return next();
    } catch {
        return res.status(500).json({ erro: 'Erro ao verificar propriedade do recurso.' });
    }
};

/**
 * EC-4: na edição, a outra pessoa do espaço pode trocar a categoria e nada mais. Qualquer outro
 * campo no corpo recusa o pedido inteiro, em vez de ser ignorado em silêncio.
 */
const verifyTransactionEdit = async (req, res, next) => {
    try {
        await connectDB();
        const { transacaoId } = req.params;
        const lancamento = mongoose.isValidObjectId(transacaoId)
            ? await Lancamento.findOne({ _id: transacaoId, ...filtroDono(membrosDe(req)) })
            : null;
        if (!lancamento) return res.status(403).json({ erro: 'Acesso negado.' });

        const ehDono = String(lancamento.usuario_id) === String(req.usuarioId);
        if (!ehDono && Object.keys(req.body || {}).some((campo) => campo !== 'categoria')) {
            return res.status(403).json({ erro: 'Em lançamento da outra pessoa, você só pode trocar a categoria.' });
        }

        req.lancamento = lancamento;
        return next();
    } catch {
        return res.status(500).json({ erro: 'Erro ao verificar propriedade do recurso.' });
    }
};

module.exports = { verifyTransactionOwnership, verifyTransactionEdit };
