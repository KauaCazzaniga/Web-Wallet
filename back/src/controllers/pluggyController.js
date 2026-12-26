// Controller: pluggyController
// Responsabilidade: status e sincronização das conexões da Pluggy de quem está logado: o dono do
//   ambiente (RP-15) ou quem cadastrou a própria credencial (EC-7).
// Depende de: services/sincronizacaoService, services/credenciaisPluggyService

'use strict';

const mongoose = require('mongoose');
const connectDB = require('../config/database');
const { acessoDe } = require('../services/credenciaisPluggyService');
const { membrosDe } = require('../utils/escopo');
const sincronizacao = require('../services/sincronizacaoService');

const VAZIO = { precisaSincronizar: false, conexoes: [] };

module.exports = {
    /** GET /api/pluggy/status */
    async status(req, res) {
        try {
            await connectDB();
            // Quem não tem acesso também não fica sabendo se o servidor está configurado.
            const acesso = await acessoDe(req.usuarioId);
            if (!acesso.origem) {
                return res.status(200).json({ disponivel: false, configurado: false, ...VAZIO });
            }
            if (!acesso.configurado) {
                return res.status(200).json({ disponivel: true, configurado: false, ...VAZIO });
            }
            const status = await sincronizacao.obterStatus(req.usuarioId, acesso);
            return res.status(200).json({ disponivel: true, configurado: true, ...status });
        } catch {
            return res.status(500).json({ erro: 'Erro ao consultar as conexões bancárias.' });
        }
    },

    /** POST /api/pluggy/conexoes/:id/sincronizar  { forcarColeta?: boolean } */
    async sincronizar(req, res) {
        try {
            await connectDB();
            const acesso = await acessoDe(req.usuarioId);
            if (!acesso.origem) {
                return res.status(403).json({ erro: 'Integração bancária não disponível para esta conta.' });
            }
            if (!acesso.configurado || !mongoose.isValidObjectId(req.params.id)) {
                return res.status(404).json({ erro: 'Conexão não encontrada.' });
            }
            const resultado = await sincronizacao.sincronizar({
                usuario_id: req.usuarioId,
                conexaoId: req.params.id,
                forcarColeta: req.body?.forcarColeta === true,
                acesso,
                espaco: { id: req.espaco?.id ?? null, membros: membrosDe(req) },
            });
            return res.status(200).json(resultado);
        } catch (erro) {
            // 401 nunca sai daqui: derrubaria a sessão no frontend.
            if (erro.publico || erro.status === 502) return res.status(erro.status).json({ erro: erro.message });
            return res.status(500).json({ erro: 'Erro ao sincronizar.' });
        }
    },
};
