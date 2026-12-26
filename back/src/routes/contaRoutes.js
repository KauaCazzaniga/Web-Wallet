// Rotas: contaRoutes
// Responsabilidade: contas bancárias do usuário.
// Depende de: contaController, authMiddleware

'use strict';

const express = require('express');
const authMiddleware = require('../middlewares/auth');
const ctrl = require('../controllers/contaController');

const router = express.Router();
router.use(authMiddleware);

router.get('/', ctrl.listar);

module.exports = router;
