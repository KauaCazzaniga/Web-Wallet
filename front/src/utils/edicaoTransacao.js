// Util: edicaoTransacao
// Responsabilidade: regras do formulário de edição de transação. Quais tipos cabem em cada
//   transação, como tipo e categoria se acompanham e o que de fato vai no PATCH.
// Depende de: utils/movimentos, utils/aportes (CATEGORIA_INVESTIMENTO), utils/dinheiro, utils/transaction

import { CATEGORIA_INVESTIMENTO } from './aportes';
import { lerReais, paraCampo } from './dinheiro';
import {
  CATEGORIA_TRANSFERENCIA, TIPO_DESPESA, TIPO_DEVOLUCAO, TIPO_RECEITA, TIPO_TRANSFERENCIA,
  direcaoDe, ehEstorno, ehTransferencia, movimentoDoTipo,
} from './movimentos';
import { dataCivil } from './transaction';

const CATEGORIA_PADRAO = 'Outros';
/** O que não é gasto não tem devolução. */
const CATEGORIAS_DE_RENDA = ['Salário', 'Receita'];

/**
 * Tipos oferecidos na edição. O sentido do dinheiro de um lançamento do banco é fato, então
 * uma saída pode ser despesa ou transferência, nunca receita. Desmarcar uma transferência
 * segue a mesma regra: o tipo volta conforme a direção. O que entrou pode ser a devolução de um gasto (RP-20), e no
 * cartão nunca é receita.
 *
 * @param {object} transacao
 * @param {{ doCartao?: boolean }} [conta]
 * @returns {string[]}
 */
export function tiposPermitidos(transacao, { doCartao = false } = {}) {
  const direcao = direcaoDe(transacao);
  const direcaoFixa = ehTransferencia(transacao) || transacao?.origem === 'pluggy';
  if (direcaoFixa && direcao) {
    if (direcao === 'saida') return [TIPO_DESPESA, TIPO_TRANSFERENCIA];
    return [...(doCartao ? [] : [TIPO_RECEITA]), TIPO_DEVOLUCAO, TIPO_TRANSFERENCIA];
  }
  return [TIPO_DESPESA, TIPO_RECEITA, TIPO_DEVOLUCAO, TIPO_TRANSFERENCIA];
}

/** Estado inicial do formulário. */
export function formularioDe(transacao) {
  return {
    tipo: ehEstorno(transacao) ? TIPO_DEVOLUCAO : transacao?.tipo || TIPO_DESPESA,
    categoria: transacao?.categoria || CATEGORIA_PADRAO,
    valor: paraCampo(transacao?.valor),
    data: dataCivil(transacao?.data || transacao?.data_hora || transacao?.createdAt) || '',
  };
}

/**
 * Troca o tipo levando a categoria junto. `Investimentos` já é categoria de transferência;
 * as demais viram `Transferência`. Na volta, uma categoria de transferência deixaria de
 * fazer sentido e cai em `Outros`, assim como `Salário` numa devolução.
 */
export function aplicarTipo(form, tipo) {
  const categoriaDeTransferencia =
    form.categoria === CATEGORIA_TRANSFERENCIA || form.categoria === CATEGORIA_INVESTIMENTO;
  if (tipo === TIPO_TRANSFERENCIA) {
    return { ...form, tipo, categoria: categoriaDeTransferencia ? form.categoria : CATEGORIA_TRANSFERENCIA };
  }
  const naoServe = categoriaDeTransferencia || (tipo === TIPO_DEVOLUCAO && CATEGORIAS_DE_RENDA.includes(form.categoria));
  return { ...form, tipo, categoria: naoServe ? CATEGORIA_PADRAO : form.categoria };
}

/** Troca a categoria. Escolher `Investimentos` torna o movimento uma transferência (RP-10). */
export function aplicarCategoria(form, categoria) {
  return categoria === CATEGORIA_INVESTIMENTO
    ? { ...form, categoria, tipo: TIPO_TRANSFERENCIA }
    : { ...form, categoria };
}

/**
 * Só os campos que mudaram. Campo enviado é campo marcado como editado, e a sincronização
 * nunca mais o atualiza (RP-7): mandar valor e data sem mudança congelaria os dois.
 *
 * @param {object} transacao - transação original
 * @param {{ tipo: string, categoria: string, valor: string, data: string }} form
 * @returns {object} corpo do PATCH, vazio se nada mudou
 */
export function montarAlteracoes(transacao, form) {
  const inicial = formularioDe(transacao);
  const alteracoes = {};
  if (form.tipo !== inicial.tipo) {
    Object.assign(alteracoes, movimentoDoTipo(form.tipo));
    // Deixou de ser devolução: sem dizer o sentido, ela continuaria abatendo.
    if (inicial.tipo === TIPO_DEVOLUCAO && form.tipo === TIPO_DESPESA) alteracoes.direcao = 'saida';
  }
  if (form.categoria !== inicial.categoria) alteracoes.categoria = form.categoria;
  if (lerReais(form.valor) !== lerReais(inicial.valor)) alteracoes.valor = lerReais(form.valor);
  if (form.data && form.data !== inicial.data) alteracoes.data_hora = form.data;
  return alteracoes;
}
