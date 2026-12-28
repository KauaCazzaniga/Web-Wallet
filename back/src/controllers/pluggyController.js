// Controller: pluggyController
// Responsabilidade: status e sincronização das conexões da Pluggy da casa. Cada conexão é lida com a credencial
//   da própria dona: a do ambiente (RP-15) ou a que ela cadastrou (EC-7).
// Depende de: services/sincronizacaoService, services/credenciaisPluggyService, model ConexaoBancaria

'use strict';

const mongoose = require('mongoose');
const connectDB = require('../config/database');
const { acessoDe } = require('../services/credenciaisPluggyService');
const ConexaoBancaria = require('../models/ConexaoBancaria');
const { filtroDono, membrosDe } = require('../utils/escopo');
const sincronizacao = require('../services/sincronizacaoService');

const VAZIO = { precisaSincronizar: false, conexoes: [] };

/**
 * Quem da casa tem acesso à Pluggy, começando por quem está logado. Os dois veem os mesmos números, então
 * qualquer um dos dois, ao abrir o app, atualiza os bancos dos dois.
 */
const acessosDaCasa = async (req) => {
    const eu = String(req.usuarioId);
    const membros = [...membrosDe(req)].map(String).sort((a, b) => Number(b === eu) - Number(a === eu));
    const acessos = await Promise.all(membros.map(async (id) => ({ id, acesso: await acessoDe(id) })));
    return acessos.filter(({ acesso }) => acesso.origem);
};

module.exports = {
    /** GET /api/pluggy/status */
    async status(req, res) {
        try {
            await connectDB();
            // Quem não tem acesso também não fica sabendo se o servidor está configurado.
            const acessos = await acessosDaCasa(req);
            const prontos = acessos.filter(({ acesso }) => acesso.configurado);
            if (!prontos.length) {
                return res.status(200).json({ disponivel: acessos.length > 0, configurado: false, ...VAZIO });
            }
            const situacoes = await Promise.all(prontos.map(({ id, acesso }) => sincronizacao.obterStatus(id, acesso)));
            return res.status(200).json({
                disponivel: true,
                configurado: true,
                precisaSincronizar: situacoes.some((s) => s.precisaSincronizar),
                conexoes: situacoes.flatMap((s) => s.conexoes),
            });
        } catch {
            return res.status(500).json({ erro: 'Erro ao consultar as conexões bancárias.' });
        }
    },

    /** POST /api/pluggy/conexoes/:id/sincronizar  { forcarColeta?: boolean } */
    async sincronizar(req, res) {
        try {
            await connectDB();
            const acessos = await acessosDaCasa(req);
            if (!acessos.length) {
                return res.status(403).json({ erro: 'Integração bancária não disponível para esta conta.' });
            }
            // A dona sai do banco e só vale dentro da casa: conexão de terceiro não é encontrada.
            const conexao = mongoose.isValidObjectId(req.params.id)
                ? await ConexaoBancaria.findOne({ _id: req.params.id, ...filtroDono(membrosDe(req)) }).select('usuario_id').lean()
                : null;
            const dona = conexao && acessos.find(({ id }) => id === String(conexao.usuario_id));
            if (!dona?.acesso.configurado) return res.status(404).json({ erro: 'Conexão não encontrada.' });
            const { id: usuario_id, acesso } = dona;
            const resultado = await sincronizacao.sincronizar({
                usuario_id,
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
