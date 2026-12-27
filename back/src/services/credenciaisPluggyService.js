// Serviço: credenciaisPluggyService
// Responsabilidade: de onde vem o acesso de cada pessoa à Pluggy (ambiente ou cadastro próprio) e
//   de quem é cada item (EC-7). O segredo só é decifrado no momento da chamada.
// Depende de: models CredencialPluggy/ItemPluggy/ConexaoBancaria/User, config/pluggy, utils/cofre,
//   services/pluggyService

'use strict';

const CredencialPluggy = require('../models/CredencialPluggy');
const ItemPluggy = require('../models/ItemPluggy');
const ConexaoBancaria = require('../models/ConexaoBancaria');
const User = require('../models/User');
const configPluggy = require('../config/pluggy');
const cofre = require('../utils/cofre');
const pluggyService = require('./pluggyService');

/** O mesmo teto do cadastro (`credencialPluggy` em middlewares/validate). */
const MAX_ITENS = 10;

/** Injetável no teste. */
const _deps = { criarCliente: pluggyService.criarCliente };

const erroHttp = (status, mensagem) => Object.assign(new Error(mensagem), { status, publico: true });

const ehDonoDoAmbiente = async (usuario_id) => {
    const user = await User.findById(usuario_id).select('email').lean();
    return configPluggy.emailTemAcesso(user?.email);
};

/**
 * Acesso de uma pessoa à Pluggy. As variáveis de ambiente valem só para `PLUGGY_USER_EMAIL` e, se
 * completas, vencem o cadastro.
 * @param {string} usuario_id
 * @returns {Promise<{ origem: 'ambiente'|'cadastro'|null, configurado: boolean, itemIds: string[] }>}
 */
const acessoDe = async (usuario_id) => {
    const donoDoAmbiente = await ehDonoDoAmbiente(usuario_id);
    if (!donoDoAmbiente || !configPluggy.estaConfigurado()) {
        const [credencial, itens] = await Promise.all([
            CredencialPluggy.findById(usuario_id).select('_id').lean(),
            ItemPluggy.find({ usuario_id }).sort({ createdAt: 1, _id: 1 }).lean(),
        ]);
        if (credencial) return { origem: 'cadastro', configurado: itens.length > 0, itemIds: itens.map((i) => i._id) };
        if (!donoDoAmbiente) return { origem: null, configurado: false, itemIds: [] };
    }

    const { itemIds } = configPluggy.obterConfig();
    // Item que outra pessoa já cadastrou continua dela, mesmo que apareça no ambiente depois.
    const deOutros = itemIds.length
        ? await ItemPluggy.find({ _id: { $in: itemIds }, usuario_id: { $ne: usuario_id } }).lean()
        : [];
    const alheios = new Set(deOutros.map((i) => i._id));
    return {
        origem: 'ambiente',
        configurado: configPluggy.estaConfigurado(),
        itemIds: itemIds.filter((id) => !alheios.has(id)),
    };
};

/**
 * Cliente da Pluggy para a credencial de uma pessoa. No cadastro, um cliente novo a cada operação:
 * a chave temporária nasce e morre com ele, então nem outra pessoa nem uma credencial trocada a usa.
 * @param {string} usuario_id
 * @param {{ origem: string|null }} acesso
 * @param {object} [clienteDoAmbiente]
 * @throws 409 quando o cadastro não pode ser lido (chave do servidor trocada, por exemplo)
 */
const clienteDe = async (usuario_id, acesso, clienteDoAmbiente = pluggyService) => {
    if (acesso.origem === 'ambiente') return clienteDoAmbiente;
    const registro = await CredencialPluggy.findById(usuario_id).select('+cifrado').lean();
    let credencial;
    try {
        credencial = JSON.parse(cofre.decifrar(registro.cifrado, usuario_id));
    } catch {
        // Sem a causa: ela poderia citar o conteúdo decifrado.
        throw erroHttp(409, 'Não foi possível ler suas credenciais bancárias. Cadastre de novo.');
    }
    return _deps.criarCliente(credencial);
};

/** Quem pode cadastrar: integrante de um espaço, ou o dono do ambiente sem as variáveis completas. */
const cadastroLiberado = async (usuario_id, temEspaco) => temEspaco || ehDonoDoAmbiente(usuario_id);

/** Situação do cadastro. Nada aqui permite reconstruir credencial ou item. */
const situacao = async (usuario_id, temEspaco) => {
    const [acesso, registro, liberado] = await Promise.all([
        acessoDe(usuario_id),
        CredencialPluggy.findById(usuario_id).lean(),
        cadastroLiberado(usuario_id, temEspaco),
    ]);
    const usaAmbiente = acesso.origem === 'ambiente' && acesso.configurado;
    return {
        origem: acesso.origem,
        configurado: acesso.configurado,
        quantidadeDeConexoes: acesso.itemIds.length,
        podeCadastrar: cofre.estaPronto() && !usaAmbiente && liberado,
        atualizadoEm: acesso.origem === 'cadastro' ? registro?.updatedAt ?? null : null,
    };
};

/** Prova que a credencial lê todos os itens. É isso que impede registrar o item de outra pessoa. */
const conferirNaPluggy = async (cliente, itemIds) => {
    for (const itemId of itemIds) await cliente.obterItem(itemId);
};

/** Recusa da Pluggy vira 422, nunca 401: no frontend, 401 derruba a sessão. */
const traduzirRecusa = (erro) => {
    if (erro?.name !== 'ErroPluggy') return erro;
    const { statusOrigem: s } = erro;
    if (s === 400 || s === 401 || s === 403) return erroHttp(422, 'A Pluggy recusou o Client ID, o Client Secret ou uma das conexões.');
    if (s === 404) return erroHttp(422, 'A Pluggy não encontrou uma das conexões informadas.');
    return erroHttp(502, erro.message);
};

const erroItemDeOutro = () => erroHttp(409, 'Uma das conexões informadas já está em uso por outra pessoa.');

/** Item de outra pessoa por qualquer dos três caminhos: ambiente, cadastro ou histórico. */
const algumItemDeOutro = async (usuario_id, itemIds) => {
    const doAmbiente = configPluggy.obterConfig().itemIds;
    if (itemIds.some((id) => doAmbiente.includes(id)) && !(await ehDonoDoAmbiente(usuario_id))) return true;
    const [itens, conexoes] = await Promise.all([
        ItemPluggy.find({ _id: { $in: itemIds }, usuario_id: { $ne: usuario_id } }).lean(),
        ConexaoBancaria.find({ itemId: { $in: itemIds }, usuario_id: { $ne: usuario_id } }).select('_id').lean(),
    ]);
    return itens.length > 0 || conexoes.length > 0;
};

/** @returns {Promise<boolean>} true se o item é novo; false se já era desta pessoa */
const registrarItem = async (usuario_id, itemId) => {
    try {
        await ItemPluggy.create({ _id: itemId, usuario_id });
        return true;
    } catch (erro) {
        if (erro?.code !== 11000) throw erro;
        const existente = await ItemPluggy.findById(itemId).lean();
        if (String(existente?.usuario_id) !== String(usuario_id)) throw erroItemDeOutro();
        return false;
    }
};

/**
 * Cadastra ou substitui as credenciais de quem está logado.
 * @param {string} usuario_id - sempre o do login
 * @param {{ clientId: string, clientSecret: string, itemIds: string[] }} dados
 * @param {boolean} temEspaco
 */
const cadastrar = async (usuario_id, { clientId, clientSecret, itemIds: informados }, temEspaco) => {
    if (!cofre.estaPronto()) {
        throw erroHttp(503, 'O servidor ainda não está preparado para guardar credenciais bancárias com segurança.');
    }
    if (!(await cadastroLiberado(usuario_id, temEspaco))) {
        throw erroHttp(403, 'Entre em um espaço antes de conectar o seu banco.');
    }
    const atual = await acessoDe(usuario_id);
    if (atual.origem === 'ambiente' && atual.configurado) {
        throw erroHttp(409, 'As suas conexões já estão configuradas no servidor.');
    }

    const itemIds = [...new Set(informados)];
    try {
        await conferirNaPluggy(_deps.criarCliente({ clientId, clientSecret }), itemIds);
    } catch (erro) {
        throw traduzirRecusa(erro);
    }
    if (await algumItemDeOutro(usuario_id, itemIds)) throw erroItemDeOutro();

    // Item antes da credencial: a unicidade do `_id` decide quem fica com ele em uma corrida.
    const novos = [];
    try {
        for (const itemId of itemIds) {
            if (await registrarItem(usuario_id, itemId)) novos.push(itemId);
        }
        const cifrado = cofre.cifrar(JSON.stringify({ clientId, clientSecret }), usuario_id);
        await CredencialPluggy.updateOne({ _id: usuario_id }, { $set: { cifrado } }, { upsert: true });
    } catch (erro) {
        await ItemPluggy.deleteMany({ _id: { $in: novos }, usuario_id }).catch(() => {});
        throw erro;
    }
    const retirados = atual.origem === 'cadastro' ? atual.itemIds.filter((id) => !itemIds.includes(id)) : [];
    if (retirados.length) await ItemPluggy.deleteMany({ _id: { $in: retirados }, usuario_id });
    return situacao(usuario_id, temEspaco);
};

/** Itens que a Pluggy diz não existirem mais (404). Qualquer outra falha não prova isso. */
const itensExtintos = async (cliente, itemIds) => {
    const extintos = new Set();
    for (const id of itemIds) {
        await cliente.obterItem(id).catch((erro) => { if (erro?.statusOrigem === 404) extintos.add(id); });
    }
    return extintos;
};

/**
 * Soma bancos a um cadastro que já existe, com as chaves guardadas. Os que já estavam ficam, menos os
 * extintos na Pluggy: enquanto constassem em uso, o mesmo banco refeito não reaproveitaria a conta
 * (RP-17) e o histórico dele viria em dobro.
 * @param {string} usuario_id - sempre o do login
 * @param {string[]} informados
 * @param {boolean} temEspaco
 */
const adicionarItens = async (usuario_id, informados, temEspaco) => {
    const atual = await acessoDe(usuario_id);
    if (atual.origem !== 'cadastro') throw erroHttp(409, 'Cadastre as suas chaves antes de adicionar outro banco.');
    const cliente = await clienteDe(usuario_id, atual);
    const extintos = await itensExtintos(cliente, atual.itemIds);
    const vivos = atual.itemIds.filter((id) => !extintos.has(id));
    const itemIds = [...new Set(informados)].filter((id) => !vivos.includes(id));
    if (!itemIds.length) throw erroHttp(409, 'Este banco já está conectado. Cada banco tem um código diferente no Meu Pluggy.');
    if (vivos.length + itemIds.length > MAX_ITENS) throw erroHttp(400, `São até ${MAX_ITENS} bancos por pessoa.`);

    try {
        await conferirNaPluggy(cliente, itemIds);
    } catch (erro) {
        throw traduzirRecusa(erro);
    }
    if (await algumItemDeOutro(usuario_id, itemIds)) throw erroItemDeOutro();
    const novos = [];
    try {
        for (const itemId of itemIds) {
            if (await registrarItem(usuario_id, itemId)) novos.push(itemId);
        }
    } catch (erro) {
        await ItemPluggy.deleteMany({ _id: { $in: novos }, usuario_id }).catch(() => {});
        throw erro;
    }
    if (extintos.size) await ItemPluggy.deleteMany({ _id: { $in: [...extintos] }, usuario_id });
    return situacao(usuario_id, temEspaco);
};

/** Confere a credencial em uso. Recusa é resultado do teste, não erro da rota. */
const testar = async (usuario_id) => {
    const acesso = await acessoDe(usuario_id);
    if (!acesso.configurado) throw erroHttp(404, 'Nenhuma credencial bancária cadastrada.');
    try {
        await conferirNaPluggy(await clienteDe(usuario_id, acesso), acesso.itemIds);
        return { ok: true, erro: null };
    } catch (erro) {
        const traduzido = traduzirRecusa(erro);
        if (!traduzido.publico) throw erro;
        return { ok: false, erro: traduzido.message };
    }
};

/** Apaga o segredo e solta os itens. As contas saem da tela; os lançamentos ficam. */
const remover = async (usuario_id) => {
    const { deletedCount } = await CredencialPluggy.deleteOne({ _id: usuario_id });
    await ItemPluggy.deleteMany({ usuario_id });
    if (!deletedCount) throw erroHttp(404, 'Nenhuma credencial bancária cadastrada.');
};

module.exports = { _deps, acessoDe, clienteDe, situacao, cadastrar, adicionarItens, testar, remover };
