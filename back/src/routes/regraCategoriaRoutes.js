// Rotas: regraCategoriaRoutes
// Responsabilidade: categorias aprendidas por destinatário.
// Depende de: regraCategoriaController, auth, espaco, validate

'use strict';

const express = require('express');
const authMiddleware = require('../middlewares/auth');
const { resolverEspaco } = require('../middlewares/espaco');
const { validate, schemas } = require('../middlewares/validate');
const ctrl = require('../controllers/regraCategoriaController');

const router = express.Router();
router.use(authMiddleware, resolverEspaco);

router.get('/', ctrl.listar);
router.post('/', validate(schemas.regraCategoria), ctrl.ensinar);
router.delete('/:id', ctrl.esquecer);

module.exports = router;
