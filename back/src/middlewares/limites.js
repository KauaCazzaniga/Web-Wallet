// Middleware: limites
// Responsabilidade: teto de tentativas por pessoa nas rotas de convite e de credencial bancária.
// Depende de: express-rate-limit, auth (req.usuarioId)

'use strict';

const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

const limitePorPessoa = () => rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    keyGenerator: (req) => req.usuarioId || ipKeyGenerator(req.ip),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { erro: 'Muitas tentativas. Aguarde alguns minutos.' },
    skip: () => process.env.NODE_ENV === 'test',
});

module.exports = { limitePorPessoa };
