// Rotas: avisoRoutes
// Responsabilidade: a tarefa diária dos e-mails de vencimento (ver `crons` em back/vercel.json).
// Depende de: calendarioController, middlewares/tarefaAgendada

'use strict';

const express = require('express');
const { tarefaAgendada } = require('../middlewares/tarefaAgendada');
const ctrl = require('../controllers/calendarioController');

const router = express.Router();
router.get('/diario', tarefaAgendada, ctrl.tarefaDiaria);

module.exports = router;
