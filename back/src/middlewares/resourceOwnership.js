// Middleware: resourceOwnership
// Responsabilidade: verificar que o recurso identificado por :transacaoId pertence ao usuário autenticado
// Depende de: authMiddleware (req.usuarioId deve estar preenchido antes)

const mongoose = require('mongoose');
const Lancamento = require('../models/Lancamento');
const connectDB = require('../config/database');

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

module.exports = { verifyTransactionOwnership };
