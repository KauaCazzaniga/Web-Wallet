// Util: edicaoTransacao
// Responsabilidade: regras do formulário de edição de transação. Quais tipos cabem em cada
//   transação, como tipo e categoria se acompanham e o que de fato vai no PATCH.
// Depende de: utils/movimentos, utils/aportes (CATEGORIA_INVESTIMENTO), utils/transaction

import { CATEGORIA_INVESTIMENTO } from './aportes';
import {
  CATEGORIA_TRANSFERENCIA, TIPO_DESPESA, TIPO_RECEITA, TIPO_TRANSFERENCIA,
  direcaoDe, ehEstorno, ehTransferencia,
} from './movimentos';
import { dataCivil } from './transaction';

const CATEGORIA_PADRAO = 'Outros';

/**
 * Tipos oferecidos na edição. O sentido do dinheiro de um lançamento do banco é fato, então
 * uma saída pode ser despesa ou transferência, nunca receita. Desmarcar uma transferência
 * segue a mesma regra: o tipo volta conforme a direção.
 *
 * @param {object} transacao
 * @returns {string[]}
 */
export function tiposPermitidos(transacao) {
  // Dinheiro que volta no cartão abate da categoria (RP-20): não vira receita.
  if (ehEstorno(transacao)) return [TIPO_DESPESA, TIPO_TRANSFERENCIA];
  const direcao = direcaoDe(transacao);
  const direcaoFixa = ehTransferencia(transacao) || transacao?.origem === 'pluggy';
  if (direcaoFixa && direcao) {
    return [direcao === 'entrada' ? TIPO_RECEITA : TIPO_DESPESA, TIPO_TRANSFERENCIA];
  }
  return [TIPO_DESPESA, TIPO_RECEITA, TIPO_TRANSFERENCIA];
}

/** Estado inicial do formulário. */
export function formularioDe(transacao) {
  return {
    tipo: transacao?.tipo || TIPO_DESPESA,
    categoria: transacao?.categoria || CATEGORIA_PADRAO,
    valor: String(transacao?.valor ?? ''),
    data: dataCivil(transacao?.data || transacao?.data_hora || transacao?.createdAt) || '',
  };
}

/**
 * Troca o tipo levando a categoria junto. `Investimentos` já é categoria de transferência;
 * as demais viram `Transferência`. Na volta, uma categoria de transferência deixaria de
 * fazer sentido e cai em `Outros`.
 */
export function aplicarTipo(form, tipo) {
  const categoriaDeTransferencia =
    form.categoria === CATEGORIA_TRANSFERENCIA || form.categoria === CATEGORIA_INVESTIMENTO;
  if (tipo === TIPO_TRANSFERENCIA) {
    return { ...form, tipo, categoria: categoriaDeTransferencia ? form.categoria : CATEGORIA_TRANSFERENCIA };
  }
  return { ...form, tipo, categoria: categoriaDeTransferencia ? CATEGORIA_PADRAO : form.categoria };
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
  if (form.tipo !== inicial.tipo) alteracoes.tipo = form.tipo;
  if (form.categoria !== inicial.categoria) alteracoes.categoria = form.categoria;
  if (Number(form.valor) !== Number(inicial.valor)) alteracoes.valor = Number(form.valor);
  if (form.data && form.data !== inicial.data) alteracoes.data_hora = form.data;
  return alteracoes;
}
