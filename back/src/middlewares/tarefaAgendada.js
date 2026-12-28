// Middleware: tarefaAgendada
// Responsabilidade: só a tarefa agendada da Vercel passa. Ela manda `Authorization: Bearer <CRON_SECRET>`.
// Depende de: crypto, CRON_SECRET

'use strict';

const crypto = require('crypto');

const resumo = (texto) => crypto.createHash('sha256').update(String(texto)).digest();

const tarefaAgendada = (req, res, next) => {
    const segredo = process.env.CRON_SECRET;
    // Falha fechada: sem o segredo configurado, "Bearer undefined" não pode valer.
    if (!segredo || segredo.length < 16) return res.status(503).json({ erro: 'Tarefa não configurada.' });
    // Resumos têm sempre o mesmo tamanho, que é o que a comparação em tempo constante exige.
    if (!crypto.timingSafeEqual(resumo(req.headers.authorization), resumo(`Bearer ${segredo}`))) {
        return res.status(403).json({ erro: 'Acesso negado.' });
    }
    return next();
};

module.exports = { tarefaAgendada };
