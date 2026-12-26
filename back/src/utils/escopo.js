// Util: escopo
// Responsabilidade: o filtro central de dono (EC-2 e EC-3). Toda consulta que pode alcançar dados
//   da outra pessoa do espaço monta o filtro aqui. Puro.
// Depende de: (nada)
//
// Falha fechada: sem pessoa válida, lança. Um `usuario_id` indefinido em uma consulta poderia
// casar com o documento de qualquer um.

'use strict';

const RE_ID = /^[0-9a-fA-F]{24}$/;

/** Só string ou ObjectId: um objeto vindo da requisição ("{ $ne: null }") nunca é um ID. */
const ehId = (valor) => (typeof valor === 'string' || valor?._bsontype === 'ObjectId') && RE_ID.test(String(valor));

const negar = () => Object.assign(new Error('Acesso negado.'), { status: 403 });

/**
 * Filtro de dono para uma ou mais pessoas.
 * @param {string|string[]} donos
 * @returns {{ usuario_id: string | { $in: string[] } }}
 * @throws 403 quando a lista está vazia ou tem algo que não é um ID
 */
const filtroDono = (donos) => {
    const ids = Array.isArray(donos) ? donos : [donos];
    if (!ids.length || !ids.every(ehId)) throw negar();
    return { usuario_id: ids.length === 1 ? ids[0] : { $in: ids } };
};

/**
 * Pessoas cujos dados a requisição pode ler, na ordem do espaço. Sem o middleware `espaco`, só a
 * própria: esquecer o middleware restringe o acesso, nunca o amplia.
 * @returns {string[]}
 */
const membrosDe = (req) => {
    const eu = req?.usuarioId;
    if (!ehId(eu)) throw negar();
    const membros = req.espaco?.membros;
    if (!membros) return [String(eu)];
    if (!membros.every(ehId) || !membros.includes(String(eu))) throw negar();
    return membros;
};

/** Donos pedidos por `?membro=`, já conferido pelo middleware, ou todos os do espaço. */
const donosDaLeitura = (req) => {
    const membros = membrosDe(req);
    if (!req.membroFiltro) return membros;
    if (!membros.includes(req.membroFiltro)) throw negar();
    return [req.membroFiltro];
};

module.exports = { ehId, filtroDono, membrosDe, donosDaLeitura };
