// Rotas: espacoRoutes
// Responsabilidade: espaço do casal, membros e convites.
// Depende de: espacoController, auth, espaco, validate, limites

'use strict';

const express = require('express');
const authMiddleware = require('../middlewares/auth');
const { resolverEspaco } = require('../middlewares/espaco');
const { validate, schemas } = require('../middlewares/validate');
const { limitePorPessoa } = require('../middlewares/limites');
const ctrl = require('../controllers/espacoController');

const router = express.Router();
const limite = limitePorPessoa();
router.use(authMiddleware);

router.get('/', ctrl.ver);
router.patch('/preferencias', validate(schemas.preferencias), ctrl.definirPreferencias);
router.put('/cor', validate(schemas.corDaCasa), resolverEspaco, ctrl.definirCorDaCasa);
// O token vai no corpo, e não na URL, para não ficar em log de acesso.
router.post('/convites/consultar', limite, validate(schemas.tokenDeConvite), ctrl.consultar);
router.post('/convites/aceitar', limite, validate(schemas.tokenDeConvite), ctrl.aceitar);
router.post('/convites', limite, validate(schemas.convite), ctrl.convidar);
router.delete('/convites/:id', ctrl.cancelar);
router.post('/sair', limite, ctrl.sair);

module.exports = router;
