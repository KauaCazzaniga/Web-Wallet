// Controller: calendarioController
// Responsabilidade: como cada pessoa é avisada (e-mail e aparelhos ligados), a busca do aparelho e a tarefa
//   diária de e-mail.
// Depende de: services/linkCalendarioService, services/avisosService, model User, config/database

'use strict';

const connectDB = require('../config/database');
const logger = require('../config/logger');
const User = require('../models/User');
const links = require('../services/linkCalendarioService');
const avisos = require('../services/avisosService');

const responder = (acao, mensagemPadrao, codigo = 200) => async (req, res) => {
    try {
        await connectDB();
        return res.status(codigo).json(await acao(req));
    } catch (erro) {
        if (erro.publico) return res.status(erro.status).json({ erro: erro.message });
        return res.status(500).json({ erro: mensagemPadrao });
    }
};

const descrever = async (usuario_id) => {
    const [pessoa, aparelhos] = await Promise.all([
        User.findById(usuario_id).select('email emailVerified avisosPorEmail').lean(), links.listar(usuario_id),
    ]);
    return {
        email: pessoa?.email || '',
        emailConfirmado: Boolean(pessoa?.emailVerified),
        avisosPorEmail: pessoa?.avisosPorEmail !== false,
        aparelhos,
    };
};

module.exports = {
    /** GET /api/calendario */
    ver: responder((req) => descrever(req.usuarioId), 'Erro ao carregar os avisos.'),

    /** PATCH /api/calendario/preferencias  { avisosPorEmail } — só a própria pessoa */
    definirPreferencias: responder(async (req) => {
        await User.updateOne({ _id: req.usuarioId }, { $set: { avisosPorEmail: req.body.avisosPorEmail } });
        return descrever(req.usuarioId);
    }, 'Não foi possível salvar.'),

    /** POST /api/calendario/aparelhos  { mostrarValor? } — o token só vem nesta resposta */
    ligar: responder((req) => links.criar(req.usuarioId, req.body), 'Não foi possível ligar o aparelho.', 201),

    /** DELETE /api/calendario/aparelhos/:id */
    desligar: responder((req) => links.desligar(req.usuarioId, req.params.id), 'Não foi possível desligar o aparelho.'),

    /** GET /api/calendario/mural/:arquivo — sem sessão: quem busca é o calendário do aparelho */
    async mural(req, res) {
        try {
            await connectDB();
            const arquivo = await links.responderAparelho(req.params.arquivo.replace(/\.ics$/, ''));
            if (!arquivo) return res.status(404).json({ erro: 'Calendário não encontrado.' });
            res.set({ 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' });
            return res.status(200).send(arquivo);
        } catch {
            // 5xx, nunca lista vazia: com um arquivo vazio o aparelho apagaria os eventos.
            return res.status(503).json({ erro: 'Tente de novo em alguns minutos.' });
        }
    },

    /** GET /api/avisos/diario — chamada pela Vercel, uma vez por dia */
    async tarefaDiaria(_req, res) {
        try {
            await connectDB();
            const resultado = await avisos.enviarAvisosDoDia();
            return res.status(resultado.falhas ? 502 : 200).json(resultado);
        } catch (erro) {
            logger.error(`[AVISOS] Tarefa diária falhou: ${erro.message}`);
            return res.status(500).json({ erro: 'Erro ao enviar os avisos.' });
        }
    },
};
