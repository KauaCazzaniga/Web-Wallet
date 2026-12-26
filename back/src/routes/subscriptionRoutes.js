const express = require('express');
const authMiddleware = require('../middlewares/auth');
const { resolverEspaco } = require('../middlewares/espaco');
const ctrl = require('../controllers/subscriptionController');

const router = express.Router();
router.use(authMiddleware, resolverEspaco);

router.get('/',           ctrl.listar);
router.post('/',          ctrl.criar);
router.put('/:id',        ctrl.editar);
router.delete('/:id',     ctrl.deletar);

module.exports = router;
