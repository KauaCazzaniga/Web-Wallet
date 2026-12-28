// Controller: espacoController
// Responsabilidade: rotas do espaço do casal. A regra vive em services/espacoService.
// Depende de: services/espacoService, config/database

'use strict';

const connectDB = require('../config/database');
const espacoService = require('../services/espacoService');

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
    /** GET /api/espaco */
    ver: responder((req) => espacoService.descrever(req.usuarioId), 'Erro ao carregar o espaço.'),

    /** PATCH /api/espaco/preferencias  { cor?, formato? } */
    definirPreferencias: responder((req) => espacoService.definirPreferencias(req.usuarioId, req.body), 'Não foi possível salvar o seu jeito.'),

    /** PUT /api/espaco/cor  { cor: '#rrggbb'|null } */
    definirCorDaCasa: responder((req) => espacoService.definirCorDaCasa(req.espaco, req.usuarioId, req.body.cor), 'Não foi possível salvar a cor da casa.'),

    /** POST /api/espaco/convites  { email } */
    convidar: responder((req) => espacoService.convidar(req.usuarioId, req.body.email), 'Erro ao criar o convite.', 201),

    /** DELETE /api/espaco/convites/:id */
    cancelar: responder(async (req) => {
        await espacoService.cancelarConvite(req.usuarioId, req.params.id);
        return { mensagem: 'Convite cancelado.' };
    }, 'Erro ao cancelar o convite.'),

    /** POST /api/espaco/convites/consultar  { token } */
    consultar: responder((req) => espacoService.consultarConvite(req.usuarioId, req.body.token), 'Erro ao consultar o convite.'),

    /** POST /api/espaco/convites/aceitar  { token } */
    aceitar: responder((req) => espacoService.aceitar(req.usuarioId, req.body.token), 'Erro ao aceitar o convite.'),

    /** POST /api/espaco/sair */
    sair: responder((req) => espacoService.sair(req.usuarioId), 'Não foi possível sair da casa. Tente de novo.'),
};
