// Serviço: lancamentos
// Responsabilidade: trocar a categoria de um lançamento e ensinar a categoria de um destinatário (EC-10).
//   Toda mudança limpa o cache de extratos, e as telas abertas recarregam sozinhas.
// Depende de: api.js, services/extratos

import api from './api';
import { limparExtratos } from './extratos';

const mudar = async (pedido) => {
  const { data } = await pedido;
  limparExtratos();
  return data;
};

/** Vale também para lançamento da outra pessoa: é o único campo que ela deixa mudar (EC-4). */
export const trocarCategoria = (id, categoria) => mudar(api.patch(`/wallet/transacao/${id}`, { categoria }));

/** @returns {Promise<{ regra: { id, destinatario, tipo, categoria }, atualizados: number }>} */
export const ensinarCategoria = (transacaoId, categoria) =>
  mudar(api.post('/regras-categoria', { transacaoId, categoria }));

export const listarRegras = async () => (await api.get('/regras-categoria')).data?.regras || [];

export const esquecerRegra = (id) => mudar(api.delete(`/regras-categoria/${id}`));
