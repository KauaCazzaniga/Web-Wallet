// Rotas: contaRoutes
// Responsabilidade: contas bancárias do usuário.
// Depende de: contaController, authMiddleware, resolverEspaco, validate

'use strict';

const express = require('express');
const authMiddleware = require('../middlewares/auth');
const { resolverEspaco } = require('../middlewares/espaco');
const { validate, schemas } = require('../middlewares/validate');
const ctrl = require('../controllers/contaController');

const router = express.Router();
router.use(authMiddleware, resolverEspaco);

router.get('/', ctrl.listar);
router.patch('/:id', validate(schemas.editarConta), ctrl.marcarConjunta);

module.exports = router;
