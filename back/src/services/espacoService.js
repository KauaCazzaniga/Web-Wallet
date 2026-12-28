// Serviço: espacoService
// Responsabilidade: o espaço do casal: quem são os membros, convite e aceite.
// Depende de: models Espaco/ConviteEspaco/User, utils/escopo

'use strict';

const crypto = require('crypto');
const Espaco = require('../models/Espaco');
const ConviteEspaco = require('../models/ConviteEspaco');
const User = require('../models/User');
const { ehId } = require('../utils/escopo');

const VALIDADE_CONVITE_MS = 24 * 60 * 60 * 1000;
const PENDENTE = Object.freeze({ usadoEm: null, canceladoEm: null });

/** O jeito de quem convidou e o de quem aceitou, enquanto ninguém escolher outro. */
const JEITO_PADRAO = Object.freeze([
    { cor: 'azul', formato: 'linhas' },
    { cor: 'rosa', formato: 'blocos' },
]);

const erroHttp = (status, mensagem) => Object.assign(new Error(mensagem), { status, publico: true });
const normalizarEmail = (email) => String(email || '').trim().toLowerCase();
const hashDoToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');

const erroConviteInvalido = () => erroHttp(404, 'Convite inválido.');
const erroConviteEncerrado = () => erroHttp(410, 'Este convite não vale mais. Peça um novo.');
const erroJaTemEspaco = () => erroHttp(409, 'Uma das duas pessoas já faz parte de um espaço.');

/**
 * Espaço de uma pessoa, lido do banco. Registro fora do formato (vazio, com mais de duas pessoas,
 * repetido) é ignorado: na dúvida, cada um só vê o que é seu.
 * @param {string} usuario_id
 * @returns {Promise<{ id: string|null, membros: string[] }>}
 * @throws 403 sem um usuário válido
 */
const resolver = async (usuario_id) => {
    if (!ehId(usuario_id)) throw erroHttp(403, 'Acesso negado.');
    const eu = String(usuario_id);
    const espaco = await Espaco.findOne({ membros: eu }).lean();
    const membros = (Array.isArray(espaco?.membros) ? espaco.membros : []).map(String);
    const valido = membros.length === 2 && membros[0] !== membros[1] && membros.every(ehId) && membros.includes(eu);
    return valido ? { id: String(espaco._id), membros } : { id: null, membros: [eu] };
};

const serializarConvite = (convite) => ({
    id: String(convite._id), email: convite.email, expiraEm: convite.expiraEm,
});

/** O espaço, seus membros e o convite em aberto de quem pergunta. */
const descrever = async (usuario_id, agora = new Date()) => {
    const { id, membros } = await resolver(usuario_id);
    const pessoas = await User.find({ _id: { $in: membros } }).select('name email preferenciaCor preferenciaFormato corDaCasa').lean();
    const pendentes = id ? [] : await ConviteEspaco
        .find({ convidadoPor: usuario_id, ...PENDENTE, expiraEm: { $gt: agora } }).sort({ createdAt: -1 }).lean();
    return {
        espacoId: id,
        membros: membros.map((m, ordem) => {
            const pessoa = pessoas.find((p) => String(p._id) === m);
            return {
                id: m,
                nome: pessoa?.name || '',
                email: pessoa?.email || '',
                voce: m === String(usuario_id),
                cor: pessoa?.preferenciaCor || JEITO_PADRAO[ordem].cor,
                formato: pessoa?.preferenciaFormato || JEITO_PADRAO[ordem].formato,
            };
        }),
        // EC-14: a de quem convidou. Quem não tem espaço é a primeira da própria lista.
        corDaCasa: pessoas.find((p) => String(p._id) === membros[0])?.corDaCasa || null,
        convite: pendentes.length ? serializarConvite(pendentes[0]) : null,
        podeConvidar: !id,
    };
};

/** Grava só o que veio, e só em quem está logado. */
const definirPreferencias = async (usuario_id, { cor, formato }) => {
    const escolhas = { ...(cor && { preferenciaCor: cor }), ...(formato && { preferenciaFormato: formato }) };
    await User.updateOne({ _id: usuario_id }, { $set: escolhas });
    return descrever(usuario_id);
};

/** A cor da casa de quem não está em uma requisição: o e-mail da manhã. null: a original. @param {string[]} membros */
const corDaCasaDe = async (membros) => (await User.findById(membros[0]).select('corDaCasa').lean())?.corDaCasa || null;

/**
 * A cor da casa (EC-14): uma só, gravada em quem convidou, por qualquer uma das duas pessoas.
 * @param {{ membros: string[] }} espaco - de `resolverEspaco`, nunca da requisição
 * @param {string|null} cor - #rrggbb já validado; null volta à original
 */
const definirCorDaCasa = async (espaco, usuario_id, cor) => {
    await User.updateOne({ _id: espaco.membros[0] }, { $set: { corDaCasa: cor } });
    return descrever(usuario_id);
};

/**
 * Cria um convite e devolve o token uma única vez. O anterior em aberto deixa de valer.
 * A resposta é a mesma exista ou não uma conta com o e-mail, para não revelar quem tem cadastro.
 * @returns {Promise<{ convite: object, token: string }>}
 */
const convidar = async (usuario_id, emailInformado, agora = new Date()) => {
    const { id } = await resolver(usuario_id);
    if (id) throw erroHttp(409, 'Seu espaço já tem duas pessoas.');

    const email = normalizarEmail(emailInformado);
    const eu = await User.findById(usuario_id).select('email emailVerified').lean();
    if (!eu?.emailVerified) throw erroHttp(403, 'Confirme o seu e-mail antes de convidar.');
    if (email === normalizarEmail(eu.email)) throw erroHttp(400, 'Convide o e-mail da outra pessoa, não o seu.');

    await cancelarPendentes([usuario_id], agora);
    const token = crypto.randomBytes(32).toString('base64url');
    const convite = await ConviteEspaco.create({
        convidadoPor: usuario_id,
        email,
        tokenHash: hashDoToken(token),
        expiraEm: new Date(agora.getTime() + VALIDADE_CONVITE_MS),
    });
    return { convite: serializarConvite(convite), token };
};

async function cancelarPendentes(usuarios, agora) {
    await ConviteEspaco.updateMany({ convidadoPor: { $in: usuarios }, ...PENDENTE }, { $set: { canceladoEm: agora } });
}

const cancelarConvite = async (usuario_id, conviteId, agora = new Date()) => {
    const cancelado = ehId(conviteId) && await ConviteEspaco.findOneAndUpdate(
        { _id: conviteId, convidadoPor: usuario_id, ...PENDENTE },
        { $set: { canceladoEm: agora } },
        { returnDocument: 'after', lean: true },
    );
    if (!cancelado) throw erroHttp(404, 'Convite não encontrado.');
};

/**
 * Convite válido para quem está logado. O e-mail é conferido antes do estado: quem não é o
 * convidado não fica sabendo se o convite foi usado, cancelado ou venceu.
 */
const obterConviteValido = async (usuario_id, token, agora) => {
    if (typeof token !== 'string' || !token) throw erroConviteInvalido();
    const convite = await ConviteEspaco.findOne({ tokenHash: hashDoToken(token) }).lean();
    if (!convite) throw erroConviteInvalido();

    const eu = await User.findById(usuario_id).select('email emailVerified').lean();
    if (!eu || normalizarEmail(eu.email) !== convite.email) {
        throw erroHttp(403, 'Este convite foi feito para outro e-mail. Entre com a conta convidada.');
    }
    if (!eu.emailVerified) throw erroHttp(403, 'Confirme o seu e-mail antes de aceitar.');
    if (convite.usadoEm || convite.canceladoEm || new Date(convite.expiraEm) <= agora) throw erroConviteEncerrado();
    return convite;
};

/**
 * O cadastro é só para quem foi convidado (EC-12): token e e-mail precisam ser do mesmo convite em
 * aberto. Não consome o convite, que só se gasta no aceite. A resposta não diz o motivo da recusa.
 * @returns {Promise<boolean>}
 */
const podeCadastrar = async (token, email, agora = new Date()) => {
    if (typeof token !== 'string' || !token) return false;
    const convite = await ConviteEspaco.findOne({
        tokenHash: hashDoToken(token), email: normalizarEmail(email), ...PENDENTE, expiraEm: { $gt: agora },
    }).lean();
    return Boolean(convite);
};

/** Quem convidou, para a pessoa conferir antes de abrir os próprios dados. */
const consultarConvite = async (usuario_id, token, agora = new Date()) => {
    const convite = await obterConviteValido(usuario_id, token, agora);
    const quem = await User.findById(convite.convidadoPor).select('name email').lean();
    if (!quem) throw erroConviteEncerrado();
    return { convidadoPor: { nome: quem.name, email: quem.email }, expiraEm: convite.expiraEm };
};

/**
 * Aceita o convite. O consumo é uma operação atômica, então dois aceites simultâneos do mesmo
 * token não passam juntos; a pessoa em dois espaços é barrada pelo índice único.
 */
const aceitar = async (usuario_id, token, agora = new Date()) => {
    const convite = await obterConviteValido(usuario_id, token, agora);
    const quemConvidou = String(convite.convidadoPor);
    const eu = String(usuario_id);
    if (quemConvidou === eu) throw erroHttp(400, 'Você não pode aceitar o próprio convite.');

    const [deQuemConvidou, meu, pessoa] = await Promise.all([
        resolver(quemConvidou), resolver(eu), User.findById(quemConvidou).select('emailVerified').lean(),
    ]);
    if (deQuemConvidou.id || meu.id) throw erroJaTemEspaco();
    if (!pessoa?.emailVerified) throw erroConviteEncerrado();

    // O índice é o que garante uma pessoa por espaço: precisa existir antes da gravação.
    await Espaco.createIndexes();
    const consumido = await ConviteEspaco.findOneAndUpdate(
        { _id: convite._id, ...PENDENTE, expiraEm: { $gt: agora } },
        { $set: { usadoEm: agora } },
        { returnDocument: 'after', lean: true },
    );
    if (!consumido) throw erroConviteEncerrado();

    try {
        await Espaco.create({ membros: [quemConvidou, eu] });
    } catch (erro) {
        if (erro?.code === 11000) throw erroJaTemEspaco();
        // Falha de infraestrutura: devolve o convite para a pessoa poder tentar de novo.
        await ConviteEspaco.updateOne({ _id: convite._id, usadoEm: agora }, { $set: { usadoEm: null } }).catch(() => {});
        throw erro;
    }
    await cancelarPendentes([quemConvidou, eu], agora);
    return descrever(eu, agora);
};

/**
 * Desfaz o espaço (EC-13). Qualquer uma das duas pode, sem depender da outra, e o efeito é imediato: o
 * espaço é lido a cada requisição. Só o vínculo some. Cada lançamento, conta, ativo, assinatura e
 * orçamento já tem uma dona e continua com ela.
 *
 * Repetir não é erro: quando as duas saem ao mesmo tempo, a segunda encontra o que queria.
 */
const sair = async (usuario_id) => {
    const { id } = await resolver(usuario_id);
    if (id) await Espaco.deleteOne({ _id: id, membros: String(usuario_id) });
    return descrever(usuario_id);
};

module.exports = {
    resolver, descrever, definirPreferencias, corDaCasaDe, definirCorDaCasa, convidar, cancelarConvite, podeCadastrar, consultarConvite, aceitar, sair,
};
