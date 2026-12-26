// Utilitário: transaction
// Responsabilidade: normalização de transações vindas de fontes diferentes (backend, import PDF)
// Depende de: utils/movimentos (direcaoDe)

import { direcaoDe } from './movimentos';

/**
 * Dia do calendário ("YYYY-MM-DD") de uma data vinda da API. Data sem hora é gravada como
 * meia-noite UTC: convertê-la para o fuso do Brasil mostraria o dia anterior. Data com hora
 * (lançamento do banco) usa o fuso local.
 * @param {string|Date|null} raw
 * @returns {string|null}
 */
export const dataCivil = (raw) => {
  const texto = raw instanceof Date && !Number.isNaN(raw.getTime()) ? raw.toISOString() : raw;
  return normalizeDate(String(texto || '').replace(/T00:00:00(\.0+)?Z$/, ''));
};

/**
 * Normaliza uma string de data para o formato "YYYY-MM-DD".
 * Aceita ISO strings, objetos Date e strings já no formato correto.
 * @param {string|Date|null} raw
 * @returns {string|null}
 */
export const normalizeDate = (raw) => {
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(raw))) return String(raw).slice(0, 10);

  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return null;

  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

/**
 * Normaliza uma transação de qualquer fonte para o formato interno padrão.
 * Usado em Relatórios e qualquer outro lugar que precisar de formato consistente.
 * @param {object} transaction - transação bruta do backend ou importada
 * @returns {{ id, data, competencia, descricao, valor, tipo, direcao, categoria }}
 */
export const normalizeTransaction = (transaction) => ({
  id: transaction?._id || transaction?.id || `${transaction?.descricao}-${transaction?.data}`,
  data: dataCivil(transaction?.data || transaction?.data_hora || transaction?.createdAt || transaction?.date),
  // Parcela conta no mês dela, que pode não ser o mês de `data` (RP-3).
  competencia: transaction?.competencia || null,
  descricao: String(transaction?.descricao || '').trim(),
  valor: Number(transaction?.valor || 0),
  // Transferência é preservada: cair no `else` a transformaria em gasto.
  tipo: ['receita', 'transferencia'].includes(transaction?.tipo) ? transaction.tipo : 'despesa',
  direcao: direcaoDe(transaction),
  categoria: transaction?.categoria || 'Outros',
});
