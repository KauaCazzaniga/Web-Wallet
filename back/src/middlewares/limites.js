// Middleware: limites
// Responsabilidade: teto de tentativas por pessoa nas rotas de convite, de credencial bancária e de
//   aparelho, e por IP no endereço do calendário, que não tem sessão.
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

/** Folgado: os aparelhos de uma casa saem pelo mesmo IP e buscam várias vezes por dia. */
const limitePorEndereco = () => rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    keyGenerator: (req) => ipKeyGenerator(req.ip),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { erro: 'Muitas tentativas. Aguarde alguns minutos.' },
    skip: () => process.env.NODE_ENV === 'test',
});

module.exports = { limitePorPessoa, limitePorEndereco };
