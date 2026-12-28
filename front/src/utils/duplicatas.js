// Util: duplicatas
// Responsabilidade: apontar, na importação de extrato, o que provavelmente já está lançado.
// Depende de: utils/movimentos, utils/transaction, utils/categorizador
//
// A descrição não decide: o mesmo Pix chega com um texto no PDF e outro pelo banco conectado. O que
// identifica o movimento é dia, valor e direção.

import { direcaoDe } from './movimentos';
import { dataCivil } from './transaction';
import { gerarChaveTransacao, normalizarDescricao } from './categorizador';

const chaveMovimento = (data, valor, direcao) =>
  `${data}::${Math.abs(Number(valor) || 0).toFixed(2)}::${direcao}`;
const chaveDoPdf = (tx) => chaveMovimento(tx.data, tx.valor, tx.tipo === 'receita' ? 'entrada' : 'saida');

/**
 * Marca as possíveis duplicatas, que vêm desmarcadas para a pessoa decidir.
 *
 * A comparação é por contagem: um lançamento já gravado explica uma linha do extrato, não todas as de
 * mesmo dia e valor. Quando há mais de uma candidata, vence a de descrição igual.
 *
 * @param {Array<{ data: string, valor: number, tipo: string, descricao: string }>} transacoes - do PDF
 * @param {Array<object>} jaLancadas - lançamentos do servidor, de qualquer origem
 * @param {Set<string>} [chavesImportadas] - chaves de importações anteriores neste navegador
 * @returns {Array<object>} as mesmas transações com `duplicada`, `avisoDuplicata` e `incluir`
 */
export const marcarDuplicatas = (transacoes, jaLancadas, chavesImportadas = new Set()) => {
  const descricoesPorMovimento = new Map();
  jaLancadas.forEach((tx) => {
    const chave = chaveMovimento(dataCivil(tx.data_hora || tx.data), tx.valor, direcaoDe(tx));
    if (!descricoesPorMovimento.has(chave)) descricoesPorMovimento.set(chave, []);
    descricoesPorMovimento.get(chave).push(normalizarDescricao(tx.descricao));
  });

  const duplicadas = new Set();
  const consumir = (tx, indice, escolher) => {
    const descricoes = descricoesPorMovimento.get(chaveDoPdf(tx));
    const posicao = descricoes ? escolher(descricoes) : -1;
    if (posicao < 0) return;
    descricoes.splice(posicao, 1);
    duplicadas.add(indice);
  };
  transacoes.forEach((tx, i) => consumir(tx, i, (d) => d.indexOf(normalizarDescricao(tx.descricao))));
  transacoes.forEach((tx, i) => { if (!duplicadas.has(i)) consumir(tx, i, (d) => d.length - 1); });

  const vistas = new Set();
  return transacoes.map((tx, i) => {
    const chave = gerarChaveTransacao(tx);
    const jaLancada = duplicadas.has(i) || chavesImportadas.has(chave);
    const avisoDuplicata = jaLancada ? 'Parece já lançado' : vistas.has(chave) ? 'Igual a outra linha deste extrato' : null;
    vistas.add(chave);
    return { ...tx, duplicada: Boolean(avisoDuplicata), avisoDuplicata, incluir: !avisoDuplicata };
  });
};
