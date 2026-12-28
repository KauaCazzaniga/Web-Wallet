// Rotas: calendarioRoutes
// Responsabilidade: avisos de cada pessoa, aparelhos ligados e o endereço que o aparelho busca.
// Depende de: calendarioController, auth, validate, limites

'use strict';

const express = require('express');
const authMiddleware = require('../middlewares/auth');
const { validate, schemas } = require('../middlewares/validate');
const { limitePorPessoa, limitePorEndereco } = require('../middlewares/limites');
const ctrl = require('../controllers/calendarioController');

const router = express.Router();

// Antes do login: o calendário do iPhone não tem sessão, só o endereço secreto.
router.get('/mural/:arquivo', limitePorEndereco(), ctrl.mural);

router.use(authMiddleware);
router.get('/', ctrl.ver);
router.patch('/preferencias', validate(schemas.preferenciasDeAviso), ctrl.definirPreferencias);
router.post('/aparelhos', limitePorPessoa(), validate(schemas.ligarAparelho), ctrl.ligar);
router.delete('/aparelhos/:id', ctrl.desligar);

module.exports = router;
