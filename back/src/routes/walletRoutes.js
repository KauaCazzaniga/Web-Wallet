const express = require('express');

const walletController = require('../controllers/walletController');
const repetidos = require('../controllers/repetidosController');
const authMiddleware = require('../middlewares/auth');
const { resolverEspaco } = require('../middlewares/espaco');
const { verifyTransactionOwnership, verifyTransactionEdit } = require('../middlewares/resourceOwnership');
const { validate, schemas } = require('../middlewares/validate');

const router = express.Router();

router.use(authMiddleware, resolverEspaco);

router.get('/meses', walletController.listarMeses);
router.get('/dashboard', walletController.obterDashboard);
router.post('/iniciar', validate(schemas.iniciarMes), walletController.iniciarMes);
router.post('/transacao', validate(schemas.transacao), walletController.adicionarTransacao);
router.post('/transacoes/importar', validate(schemas.importacao), walletController.importarTransacoes);
router.get('/repetidos', repetidos.listar);
router.post('/repetidos/juntar', repetidos.juntar);
router.post('/repetidos/separar', repetidos.separar);
router.get('/extrato/:competencia', walletController.obterExtrato);
router.patch('/transacao/:transacaoId', verifyTransactionEdit, validate(schemas.editarTransacao), walletController.editarTransacao);
router.patch('/:competencia/transacao/:transacaoId', verifyTransactionEdit, validate(schemas.editarTransacao), walletController.editarTransacao);
router.delete('/transacao/:transacaoId', verifyTransactionOwnership, walletController.deletarTransacao);
router.delete('/:competencia/transacao/:transacaoId', verifyTransactionOwnership, walletController.deletarTransacao);
router.put('/:competencia/limites', validate(schemas.definirLimites), walletController.definirLimites);
router.patch('/:competencia/limites', validate(schemas.alterarLimites), walletController.alterarLimites);

module.exports = router;
