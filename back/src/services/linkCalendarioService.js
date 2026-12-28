// Serviço: linkCalendarioService
// Responsabilidade: ligar um aparelho ao mural e responder à busca dele (CV-6). O token é a única chave do
//   endereço: guardado só como hash, e apagado ao desligar.
// Depende de: models LinkCalendario/Vencimento, services/espacoService, utils/calendarioIcs

'use strict';

const crypto = require('crypto');
const LinkCalendario = require('../models/LinkCalendario');
const Vencimento = require('../models/Vencimento');
const espacoService = require('./espacoService');
const { montarCalendario } = require('../utils/calendarioIcs');
const { ehId, filtroDono } = require('../utils/escopo');
const { diaCivil } = require('../utils/lancamentos');
const { somarDias } = require('../utils/vencimentos');

const MAXIMO_POR_PESSOA = 5;
const TOKEN = /^[\w-]{43}$/;
/** O aparelho busca várias vezes por dia: gravar toda vez não diria nada a mais. */
const INTERVALO_DO_REGISTRO = 15 * 60 * 1000;

const erroHttp = (status, mensagem) => Object.assign(new Error(mensagem), { status, publico: true });
const hashDoToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

const serializar = (l) => ({
    id: String(l._id), mostrarValor: Boolean(l.mostrarValor), criadoEm: l.createdAt, ultimoAcesso: l.ultimoAcesso ?? null,
});

const listar = async (usuario_id) =>
    (await LinkCalendario.find(filtroDono(usuario_id)).sort({ createdAt: 1 }).lean()).map(serializar);

/** O token só existe nesta resposta. */
const criar = async (usuario_id, { mostrarValor }) => {
    if ((await listar(usuario_id)).length >= MAXIMO_POR_PESSOA) {
        throw erroHttp(409, `Você já ligou ${MAXIMO_POR_PESSOA} aparelhos. Desligue um que não usa mais.`);
    }
    const token = crypto.randomBytes(32).toString('base64url');
    const link = await LinkCalendario.create({ usuario_id, mostrarValor, tokenHash: hashDoToken(token) });
    return { link: serializar(link), token };
};

const desligar = async (usuario_id, id) => {
    const { deletedCount } = ehId(id) ? await LinkCalendario.deleteOne({ _id: id, ...filtroDono(usuario_id) }) : { deletedCount: 0 };
    if (!deletedCount) throw erroHttp(404, 'Ligação não encontrada.');
    return { mensagem: 'Aparelho desligado.' };
};

/**
 * O arquivo para o aparelho, com o mês passado e o próximo ano. O espaço é lido agora: quem saiu da casa
 * deixa de receber o mural da outra pessoa na busca seguinte.
 * @returns {Promise<string|null>} null quando o endereço não vale, sem dizer por quê
 */
const responderAparelho = async (token, agora = new Date()) => {
    if (typeof token !== 'string' || !TOKEN.test(token)) return null;
    const link = await LinkCalendario.findOne({ tokenHash: hashDoToken(token) }).lean();
    if (!link) return null;

    const { membros } = await espacoService.resolver(link.usuario_id);
    const vencimentos = await Vencimento.find({ ...filtroDono(membros), ativo: true }).lean();
    if (!link.ultimoAcesso || agora - new Date(link.ultimoAcesso) > INTERVALO_DO_REGISTRO) {
        await LinkCalendario.updateOne({ _id: link._id }, { $set: { ultimoAcesso: agora } });
    }
    const hoje = diaCivil(agora);
    return montarCalendario(vencimentos, { de: somarDias(hoje, -31), ate: somarDias(hoje, 366), mostrarValor: link.mostrarValor, agora });
};

module.exports = { listar, criar, desligar, responderAparelho };
