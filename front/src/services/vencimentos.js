// Serviço: vencimentos
// Responsabilidade: o mural do calendário e como cada pessoa é avisada (e-mail e aparelhos ligados).
// Depende de: api.js

import api from './api';

const dados = (resposta) => resposta.data;

/** @returns {Promise<object[]>} os da casa toda */
export const listarVencimentos = () => api.get('/vencimentos').then((r) => r.data.vencimentos);
export const criarVencimento = (vencimento) => api.post('/vencimentos', vencimento).then(dados);
/** Só a dona. */
export const editarVencimento = (id, mudancas) => api.patch(`/vencimentos/${id}`, mudancas).then(dados);
export const excluirVencimento = (id) => api.delete(`/vencimentos/${id}`).then(dados);
/** Vale para um dia só; qualquer um dos dois marca. */
export const marcarPago = (id, dia, pago) => api.patch(`/vencimentos/${id}/pago`, { dia, pago }).then(dados);

/** @returns {Promise<{ email: string, emailConfirmado: boolean, avisosPorEmail: boolean, aparelhos: object[] }>} */
export const obterAvisos = () => api.get('/calendario').then(dados);
export const definirAvisosPorEmail = (avisosPorEmail) => api.patch('/calendario/preferencias', { avisosPorEmail }).then(dados);
/** O token só vem nesta resposta. @returns {Promise<{ link: object, token: string }>} */
export const ligarAparelho = (mostrarValor) => api.post('/calendario/aparelhos', { mostrarValor }).then(dados);
export const desligarAparelho = (id) => api.delete(`/calendario/aparelhos/${id}`).then(dados);

/**
 * O endereço secreto que o calendário do aparelho busca. `webcal:` faz o iPhone oferecer a assinatura, em vez
 * de importar uma cópia que nunca mais muda.
 * @returns {{ abrir: string, copiar: string }}
 */
export const enderecosDoCalendario = (token) => {
  const copiar = new URL(`${api.defaults.baseURL}/calendario/mural/${token}.ics`, window.location.origin).href;
  return { abrir: copiar.replace(/^https?:/, 'webcal:'), copiar };
};
