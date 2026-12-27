// Controller: regraCategoriaController
// Responsabilidade: categorias aprendidas da casa (EC-10). A regra vive em services/regraCategoriaService.
// Depende de: services/regraCategoriaService, utils/escopo, config/database

'use strict';

const connectDB = require('../config/database');
const regras = require('../services/regraCategoriaService');
const { membrosDe } = require('../utils/escopo');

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
    /** GET /api/regras-categoria */
    listar: responder((req) => regras.listar(membrosDe(req)), 'Não foi possível carregar as categorias aprendidas.'),

    /** POST /api/regras-categoria  { transacaoId, categoria } */
    ensinar: responder((req) => regras.ensinar(req.usuarioId, membrosDe(req), req.body), 'Não foi possível guardar a categoria.', 201),

    /** POST /api/regras-categoria/sugerir  { lancamentos: [{ descricao, tipo }] } */
    sugerir: responder((req) => regras.sugerir(membrosDe(req), req.body.lancamentos), 'Não foi possível consultar as categorias aprendidas.'),

    /** DELETE /api/regras-categoria/:id */
    esquecer: responder((req) => regras.esquecer(membrosDe(req), req.params.id), 'Não foi possível desfazer.'),
};
