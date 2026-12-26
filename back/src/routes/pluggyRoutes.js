// Rotas: pluggyRoutes
// Responsabilidade: conexões bancárias da Pluggy. O acesso por e-mail (RP-15) é do controller.
// Depende de: pluggyController, authMiddleware

'use strict';

const express = require('express');
const authMiddleware = require('../middlewares/auth');
const ctrl = require('../controllers/pluggyController');

const router = express.Router();
router.use(authMiddleware);

router.get('/status', ctrl.status);
router.post('/conexoes/:id/sincronizar', ctrl.sincronizar);

module.exports = router;
