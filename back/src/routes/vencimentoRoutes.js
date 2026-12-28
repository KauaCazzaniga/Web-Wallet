// Rotas: vencimentoRoutes
// Responsabilidade: o mural de vencimentos da casa.
// Depende de: vencimentoController, auth, espaco, validate

'use strict';

const express = require('express');
const authMiddleware = require('../middlewares/auth');
const { resolverEspaco } = require('../middlewares/espaco');
const { validate, schemas } = require('../middlewares/validate');
const ctrl = require('../controllers/vencimentoController');

const router = express.Router();
router.use(authMiddleware, resolverEspaco);

router.get('/', ctrl.listar);
router.post('/', validate(schemas.criarVencimento), ctrl.criar);
router.patch('/:id/pago', validate(schemas.vencimentoPago), ctrl.marcarPago);
router.patch('/:id', validate(schemas.editarVencimento), ctrl.editar);
router.delete('/:id', ctrl.excluir);

module.exports = router;
