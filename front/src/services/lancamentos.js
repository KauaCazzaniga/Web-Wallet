// Serviço: lancamentos
// Responsabilidade: lançar à mão, trocar a categoria e ensinar a categoria de um destinatário (EC-10).
//   Toda mudança limpa o cache de extratos, e as telas abertas recarregam sozinhas.
// Depende de: api.js, services/extratos

import api from './api';
import { limparExtratos } from './extratos';

const mudar = async (pedido) => {
  const { data } = await pedido;
  limparExtratos();
  return data;
};

/**
 * O mês é o da data.
 * @param {{ tipo, valor, descricao, categoria, data: string, novoDestino?: object }} form
 * @returns {Promise<string>} a competência em que entrou
 */
export const criarLancamento = async ({ data, ...form }) => {
  const competencia = data.slice(0, 7);
  await mudar(api.post('/wallet/transacao', {
    ...form, descricao: form.descricao.trim(), valor: Number(form.valor), competencia, data_hora: data,
  }));
  return competencia;
};

/** Vale também para lançamento da outra pessoa: é o único campo que ela deixa mudar (EC-4). */
export const trocarCategoria = (id, categoria) => mudar(api.patch(`/wallet/transacao/${id}`, { categoria }));

/** @returns {Promise<{ regra: { id, destinatario, tipo, categoria }, atualizados: number }>} */
export const ensinarCategoria = (transacaoId, categoria) =>
  mudar(api.post('/regras-categoria', { transacaoId, categoria }));

export const listarRegras = async () => (await api.get('/regras-categoria')).data?.regras || [];

/**
 * Categoria aprendida de cada lançamento lido de um PDF, na mesma ordem; null quando não há.
 * @param {Array<{ descricao: string, tipo: string }>} lancamentos
 */
export const sugerirCategorias = async (lancamentos) =>
  (await api.post('/regras-categoria/sugerir', { lancamentos })).data?.sugestoes || [];

export const esquecerRegra = (id) => mudar(api.delete(`/regras-categoria/${id}`));
