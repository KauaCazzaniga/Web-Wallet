// Serviço: vencimentoService
// Responsabilidade: o mural do calendário. Os dois veem tudo e os dois marcam como pago; só a dona muda
//   ou tira o recado (CV-2).
// Depende de: model Vencimento, utils/escopo, utils/vencimentos

'use strict';

const Vencimento = require('../models/Vencimento');
const { ehId, filtroDono } = require('../utils/escopo');
const { ocorrencias } = require('../utils/vencimentos');

const MAXIMO_POR_PESSOA = 200;

const erroHttp = (status, mensagem) => Object.assign(new Error(mensagem), { status, publico: true });

const serializar = (v) => ({
    _id: String(v._id),
    usuario_id: String(v.usuario_id),
    titulo: v.titulo,
    valor: v.valor ?? null,
    data: v.data,
    repeticao: v.repeticao,
    avisos: [...(v.avisos || [])].sort((a, b) => b - a),
    pagos: (v.pagos || []).map((p) => ({ dia: p.dia, por: String(p.por) })),
});

const listar = async (donos) => {
    const lista = await Vencimento.find({ ...filtroDono(donos), ativo: true }).sort({ data: 1 }).lean();
    return lista.map(serializar);
};

const criar = async (usuario_id, dados) => {
    const meus = await Vencimento.find({ ...filtroDono(usuario_id), ativo: true }).select('_id').lean();
    if (meus.length >= MAXIMO_POR_PESSOA) {
        throw erroHttp(409, `O mural chegou a ${MAXIMO_POR_PESSOA} vencimentos seus. Exclua algum que não usa mais.`);
    }
    return serializar(await Vencimento.create({ ...dados, usuario_id }));
};

/** Acha no espaço, para saber dizer "não é seu" (403) sem revelar o de um estranho (404). */
const achar = async (membros, id) => {
    const achado = ehId(id) && await Vencimento.findOne({ _id: id, ...filtroDono(membros), ativo: true }).lean();
    if (!achado) throw erroHttp(404, 'Vencimento não encontrado.');
    return achado;
};
const acharMeu = async (usuario_id, membros, id) => {
    const achado = await achar(membros, id);
    if (String(achado.usuario_id) !== String(usuario_id)) throw erroHttp(403, 'Só quem criou pode mudar este vencimento.');
    return achado;
};
const OPCOES = Object.freeze({ returnDocument: 'after', lean: true, runValidators: true });
const gravar = async (achado, mudancas) => {
    const salvo = await Vencimento.findOneAndUpdate(
        { _id: achado._id, usuario_id: achado.usuario_id, ativo: true }, { $set: mudancas }, OPCOES,
    );
    if (!salvo) throw erroHttp(404, 'Vencimento não encontrado.');
    return serializar(salvo);
};

const editar = async (usuario_id, membros, id, dados) => gravar(await acharMeu(usuario_id, membros, id), dados);

const excluir = async (usuario_id, membros, id) => {
    await gravar(await acharMeu(usuario_id, membros, id), { ativo: false });
    return { mensagem: 'Vencimento excluído.' };
};

/** Vale para um dia só: o do mês que vem continua em aberto. Repetir não muda nada. */
const marcarPago = async (usuario_id, membros, id, { dia, pago }) => {
    const achado = await achar(membros, id);
    if (!ocorrencias(achado, dia, dia).length) throw erroHttp(400, 'Este vencimento não cai neste dia.');
    // Mexe só neste dia: os dois podem marcar meses diferentes ao mesmo tempo.
    const base = { _id: achado._id, ativo: true };
    const salvo = pago
        ? await Vencimento.findOneAndUpdate({ ...base, 'pagos.dia': { $ne: dia } }, { $push: { pagos: { dia, por: usuario_id } } }, OPCOES)
        : await Vencimento.findOneAndUpdate(base, { $pull: { pagos: { dia } } }, OPCOES);
    // Sem resultado: já estava marcado por alguém, e vale quem marcou primeiro.
    return serializar(salvo || await achar(membros, id));
};

module.exports = { listar, criar, editar, excluir, marcarPago };
