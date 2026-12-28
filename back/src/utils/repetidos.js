// Util: repetidos
// Responsabilidade: achar o gasto que entrou duas vezes: lançado à mão (ou por PDF) e depois trazido pelo banco
//   (RP-21). Só aponta: juntar ou separar é decisão da pessoa.
// Depende de: utils/categorizador

'use strict';

const { normalizarDescricao } = require('./categorizador');

/** Entre a compra e o dia que o banco informa. */
const DIAS_ENTRE_OS_DOIS = 3;

const centavos = (l) => Math.round(Number(l.valor) * 100);
const distancia = (a, b) => Math.abs(new Date(a.data_hora) - new Date(b.data_hora)) / 86400000;
const visivel = (l) => !l.deletadoEm && !l.ausenteDesde;

/**
 * Podem ser o mesmo movimento? Mesma pessoa, valor e direção, em até 3 dias, e a pessoa ainda não disse que são dois.
 * Transferência não conta em dobro, e aporte manual move o saldo de um ativo: os dois ficam de fora.
 */
const podemSerOMesmo = (nosso, doBanco) => nosso.origem !== 'pluggy' && doBanco.origem === 'pluggy'
    && visivel(nosso) && visivel(doBanco)
    && String(nosso.usuario_id) === String(doBanco.usuario_id)
    && nosso.tipo !== 'transferencia' && nosso.tipo === doBanco.tipo
    && nosso.direcao === doBanco.direcao
    && centavos(nosso) === centavos(doBanco)
    && !nosso.investimentoRef?.destinoId
    && distancia(nosso, doBanco) <= DIAS_ENTRE_OS_DOIS
    && !(nosso.diferenteDe || []).some((id) => String(id) === String(doBanco._id));

const mesmoTexto = (a, b) => normalizarDescricao(a.descricao) === normalizarDescricao(b.descricao);

/**
 * Pares prováveis, um para um: o de mesma descrição primeiro, depois o de dia mais próximo.
 * @param {object[]} lancamentos
 * @returns {Array<{ nosso: object, doBanco: object }>}
 */
const encontrarRepetidos = (lancamentos) => {
    const doBanco = lancamentos.filter((l) => l.origem === 'pluggy');
    const candidatos = lancamentos.filter((l) => l.origem !== 'pluggy').flatMap((nosso) =>
        doBanco.filter((b) => podemSerOMesmo(nosso, b)).map((b) => ({ nosso, doBanco: b })));
    candidatos.sort((x, y) => Number(mesmoTexto(y.nosso, y.doBanco)) - Number(mesmoTexto(x.nosso, x.doBanco))
        || distancia(x.nosso, x.doBanco) - distancia(y.nosso, y.doBanco));
    const usados = new Set();
    return candidatos.filter(({ nosso, doBanco: b }) => {
        if (usados.has(nosso) || usados.has(b)) return false;
        usados.add(nosso).add(b);
        return true;
    });
};

module.exports = { DIAS_ENTRE_OS_DOIS, podemSerOMesmo, encontrarRepetidos };
