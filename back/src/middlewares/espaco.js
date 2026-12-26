// Middleware: espaco
// Responsabilidade: resolver no banco, a cada requisição, o espaço de quem está logado, e conferir
//   o filtro opcional `?membro=`. Preenche `req.espaco` e `req.membroFiltro`.
// Depende de: auth (req.usuarioId), services/espacoService

'use strict';

const connectDB = require('../config/database');
const espacoService = require('../services/espacoService');

const resolverEspaco = async (req, res, next) => {
    try {
        await connectDB();
        req.espaco = await espacoService.resolver(req.usuarioId);
    } catch (erro) {
        if (erro.status === 403) return res.status(403).json({ erro: 'Acesso negado.' });
        return res.status(500).json({ erro: 'Erro ao identificar o espaço.' });
    }

    const { membro } = req.query || {};
    if (membro !== undefined && membro !== '') {
        // Lista ou objeto na query também cai aqui: `includes` só aceita a string exata.
        if (!req.espaco.membros.includes(membro)) {
            return res.status(403).json({ erro: 'Esta pessoa não faz parte do seu espaço.' });
        }
        req.membroFiltro = membro;
    }
    return next();
};

module.exports = { resolverEspaco };
