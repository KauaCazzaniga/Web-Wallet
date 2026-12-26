const express = require('express');
const authMiddleware = require('../middlewares/auth');
const { validate, schemas } = require('../middlewares/validate');
const ctrl = require('../controllers/categoriaController');

const router = express.Router();
router.use(authMiddleware);

router.get('/',       ctrl.listar);
router.post('/',      validate(schemas.criarCategoria), ctrl.criar);
router.patch('/:id',  validate(schemas.editarCategoria), ctrl.editar);
router.delete('/:id', ctrl.remover);

module.exports = router;
