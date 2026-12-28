// Controller: vencimentoController
// Responsabilidade: rotas do mural de vencimentos. A regra vive em services/vencimentoService.
// Depende de: services/vencimentoService, config/database, utils/escopo

'use strict';

const connectDB = require('../config/database');
const vencimentos = require('../services/vencimentoService');
const { donosDaLeitura, membrosDe } = require('../utils/escopo');

/** Só mensagem escrita pelo serviço chega ao cliente. */
const responder = (acao, mensagemPadrao, codigo = 200) => async (req, res) => {
    try {
        await connectDB();
        return res.status(codigo).json(await acao(req));
    } catch (erro) {
        if (erro.publico) return res.status(erro.status).json({ erro: erro.message });
        return res.status(500).json({ erro: mensagemPadrao });
    }
};

module.exports = {
    /** GET /api/vencimentos */
    listar: responder(async (req) => ({ vencimentos: await vencimentos.listar(donosDaLeitura(req)) }), 'Erro ao carregar os vencimentos.'),

    /** POST /api/vencimentos  { titulo, data, valor?, repeticao?, avisos? } */
    criar: responder((req) => vencimentos.criar(req.usuarioId, req.body), 'Não foi possível salvar o vencimento.', 201),

    /** PATCH /api/vencimentos/:id — só a dona */
    editar: responder((req) => vencimentos.editar(req.usuarioId, membrosDe(req), req.params.id, req.body), 'Não foi possível salvar o vencimento.'),

    /** PATCH /api/vencimentos/:id/pago  { dia, pago } — as duas pessoas da casa */
    marcarPago: responder((req) => vencimentos.marcarPago(req.usuarioId, membrosDe(req), req.params.id, req.body), 'Não foi possível salvar o vencimento.'),

    /** DELETE /api/vencimentos/:id — só a dona */
    excluir: responder((req) => vencimentos.excluir(req.usuarioId, membrosDe(req), req.params.id), 'Não foi possível excluir o vencimento.'),
};
