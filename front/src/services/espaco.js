// Serviço: espaco
// Responsabilidade: o espaço do casal: membros, o jeito de cada um, a cor da casa, convite, conta conjunta e
//   as credenciais do banco. O token do convite vai sempre no corpo, nunca na URL.
// Depende de: api.js

import api from './api';

const dados = (resposta) => resposta.data;

/** @returns {Promise<{ espacoId: string|null, membros: object[], convite: object|null, podeConvidar: boolean, corDaCasa: string|null }>} */
export const obterEspaco = () => api.get('/espaco').then(dados);

/** @param {{ cor?: 'azul'|'rosa', formato?: 'linhas'|'blocos' }} escolhas - só as da própria pessoa */
export const salvarPreferencias = (escolhas) => api.patch('/espaco/preferencias', escolhas).then(dados);

/** @param {string|null} cor - #rrggbb, ou null para a original. Vale para os dois (EC-14). */
export const salvarCorDaCasa = (cor) => api.put('/espaco/cor', { cor }).then(dados);

/** O token só vem nesta resposta. @returns {Promise<{ convite: object, token: string }>} */
export const criarConvite = (email) => api.post('/espaco/convites', { email }).then(dados);
export const cancelarConvite = (id) => api.delete(`/espaco/convites/${id}`).then(dados);
export const consultarConvite = (token) => api.post('/espaco/convites/consultar', { token }).then(dados);
export const aceitarConvite = (token) => api.post('/espaco/convites/aceitar', { token }).then(dados);

/** Desfaz a casa para as duas pessoas. @returns o espaço de quem saiu, já sozinha */
export const sairDoEspaco = () => api.post('/espaco/sair').then(dados);

export const marcarConjunta = (contaId, conjunta) => api.patch(`/contas/${contaId}`, { conjunta }).then(dados);

/** Situação do cadastro. Nenhuma resposta traz chave ou segredo. */
export const obterCredenciais = () => api.get('/pluggy/credenciais').then(dados);
/** Confere cada conexão no banco antes de gravar, então demora mais que o normal. */
export const salvarCredenciais = (credenciais) =>
  api.put('/pluggy/credenciais', credenciais, { timeout: 60_000 }).then(dados);
/** Soma bancos ao cadastro, com as chaves já guardadas. */
export const adicionarBancos = (itemIds) =>
  api.post('/pluggy/credenciais/conexoes', { itemIds }, { timeout: 60_000 }).then(dados);
export const testarCredenciais = () => api.post('/pluggy/credenciais/testar', {}, { timeout: 60_000 }).then(dados);
export const removerCredenciais = () => api.delete('/pluggy/credenciais').then(dados);
