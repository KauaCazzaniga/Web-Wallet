// Controller: pluggyController
// Responsabilidade: status e sincronização das conexões da Pluggy, só para o usuário autorizado (RP-15).
// Depende de: services/sincronizacaoService, config/pluggy, models/User

'use strict';

const mongoose = require('mongoose');
const User = require('../models/User');
const connectDB = require('../config/database');
const { estaConfigurado, emailTemAcesso } = require('../config/pluggy');
const sincronizacao = require('../services/sincronizacaoService');

const usuarioTemAcesso = async (usuario_id) => {
    const user = await User.findById(usuario_id).select('email').lean();
    return emailTemAcesso(user?.email);
};

const VAZIO = { precisaSincronizar: false, conexoes: [] };

module.exports = {
    /** GET /api/pluggy/status */
    async status(req, res) {
        try {
            await connectDB();
            // Quem não tem acesso também não fica sabendo se o servidor está configurado.
            if (!(await usuarioTemAcesso(req.usuarioId))) {
                return res.status(200).json({ disponivel: false, configurado: false, ...VAZIO });
            }
            if (!estaConfigurado()) {
                return res.status(200).json({ disponivel: true, configurado: false, ...VAZIO });
            }
            const status = await sincronizacao.obterStatus(req.usuarioId);
            return res.status(200).json({ disponivel: true, configurado: true, ...status });
        } catch {
            return res.status(500).json({ erro: 'Erro ao consultar as conexões bancárias.' });
        }
    },

    /** POST /api/pluggy/conexoes/:id/sincronizar  { forcarColeta?: boolean } */
    async sincronizar(req, res) {
        try {
            await connectDB();
            if (!(await usuarioTemAcesso(req.usuarioId))) {
                return res.status(403).json({ erro: 'Integração bancária não disponível para esta conta.' });
            }
            if (!estaConfigurado() || !mongoose.isValidObjectId(req.params.id)) {
                return res.status(404).json({ erro: 'Conexão não encontrada.' });
            }
            const resultado = await sincronizacao.sincronizar({
                usuario_id: req.usuarioId,
                conexaoId: req.params.id,
                forcarColeta: req.body?.forcarColeta === true,
            });
            return res.status(200).json(resultado);
        } catch (erro) {
            // 401 nunca sai daqui: derrubaria a sessão no frontend.
            if (erro.publico || erro.status === 502) return res.status(erro.status).json({ erro: erro.message });
            return res.status(500).json({ erro: 'Erro ao sincronizar.' });
        }
    },
};
