// Rotas: pluggyRoutes
// Responsabilidade: conexões bancárias da casa e credenciais da Pluggy, estas só de quem está logado (EC-7).
// Depende de: pluggyController, credencialPluggyController, authMiddleware, resolverEspaco

'use strict';

const express = require('express');
const authMiddleware = require('../middlewares/auth');
const { resolverEspaco } = require('../middlewares/espaco');
const { validate, schemas } = require('../middlewares/validate');
const { limitePorPessoa } = require('../middlewares/limites');
const credenciais = require('../controllers/credencialPluggyController');
const ctrl = require('../controllers/pluggyController');

const router = express.Router();
const limite = limitePorPessoa();
router.use(authMiddleware, resolverEspaco);

router.get('/status', ctrl.status);
router.post('/conexoes/:id/sincronizar', ctrl.sincronizar);

router.get('/credenciais', credenciais.situacao);
router.put('/credenciais', limite, validate(schemas.credencialPluggy), credenciais.cadastrar);
router.post('/credenciais/conexoes', limite, validate(schemas.conexoesPluggy), credenciais.adicionar);
router.post('/credenciais/testar', limite, credenciais.testar);
router.delete('/credenciais', credenciais.remover);

module.exports = router;
