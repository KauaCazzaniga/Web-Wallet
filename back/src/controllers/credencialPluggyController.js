// Controller: credencialPluggyController
// Responsabilidade: credencial da Pluggy de quem está logado. Nenhuma resposta traz Client ID,
//   Client Secret ou itemId. A regra vive em services/credenciaisPluggyService (EC-7).
// Depende de: services/credenciaisPluggyService, utils/escopo

'use strict';

const connectDB = require('../config/database');
const logger = require('../config/logger');
const credenciais = require('../services/credenciaisPluggyService');
const { membrosDe } = require('../utils/escopo');

const temEspaco = (req) => membrosDe(req).length > 1;

const responder = (acao, mensagemPadrao) => async (req, res) => {
    try {
        await connectDB();
        return res.status(200).json(await acao(req));
    } catch (erro) {
        if (erro.publico) return res.status(erro.status).json({ erro: erro.message });
        // Só o nome: a mensagem de um erro de validação ou do driver pode citar o segredo.
        logger.error(`[pluggy] credencial: ${erro?.name} (${erro?.code ?? 'sem codigo'})`);
        return res.status(500).json({ erro: mensagemPadrao });
    }
};

module.exports = {
    /** GET /api/pluggy/credenciais */
    situacao: responder((req) => credenciais.situacao(req.usuarioId, temEspaco(req)), 'Erro ao consultar as credenciais.'),

    /** PUT /api/pluggy/credenciais  { clientId, clientSecret, itemIds } */
    cadastrar: responder((req) => credenciais.cadastrar(req.usuarioId, req.body, temEspaco(req)), 'Erro ao salvar as credenciais.'),

    /** POST /api/pluggy/credenciais/testar */
    testar: responder((req) => credenciais.testar(req.usuarioId), 'Erro ao testar as credenciais.'),

    /** POST /api/pluggy/credenciais/conexoes  { itemIds }: soma bancos sem pedir as chaves de novo */
    adicionar: responder((req) => credenciais.adicionarItens(req.usuarioId, req.body.itemIds, temEspaco(req)), 'Erro ao adicionar o banco.'),

    /** DELETE /api/pluggy/credenciais */
    remover: responder(async (req) => {
        await credenciais.remover(req.usuarioId);
        return { mensagem: 'Credenciais removidas.' };
    }, 'Erro ao remover as credenciais.'),
};
