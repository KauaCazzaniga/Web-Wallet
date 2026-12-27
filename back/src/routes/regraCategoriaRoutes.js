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
// POST e não GET: descrição de extrato não pode ir na URL, que fica em log.
router.post('/sugerir', validate(schemas.sugerirCategorias), ctrl.sugerir);
router.delete('/:id', ctrl.esquecer);

module.exports = router;
