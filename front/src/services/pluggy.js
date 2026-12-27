// Serviço: pluggy
// Responsabilidade: wrapper axios da conexão bancária (status, sincronização e contas).
// Depende de: api.js (instância axios com JWT)

import api from './api';

/** Ler meses de extrato no banco passa fácil dos 10 s padrão da instância. */
export const TEMPO_LIMITE_SINCRONIZACAO_MS = 120_000;

/**
 * @returns {Promise<{ disponivel: boolean, configurado: boolean, precisaSincronizar: boolean,
 *   conexoes: Array<{ id: string, nome: string, status: string,
 *                     ultimaSincronizacao: string|null, dadosDe: string|null, erro: string|null }> }>}
 */
export const obterStatusPluggy = async () => {
  const { data } = await api.get('/pluggy/status');
  return data;
};

/**
 * Sincroniza uma conexão. `forcarColeta` pede ao banco dados novos; sem ele, só lê o que
 * o agregador já tem.
 * @param {string} id
 * @param {{ forcarColeta?: boolean }} [opcoes]
 * @returns {Promise<{ novos: number, atualizados: number, removidos: number, coleta: string, conexao: object }>}
 */
export const sincronizarConexao = async (id, { forcarColeta = false } = {}) => {
  const { data } = await api.post(
    `/pluggy/conexoes/${id}/sincronizar`,
    { forcarColeta },
    { timeout: TEMPO_LIMITE_SINCRONIZACAO_MS },
  );
  return data;
};

/** @returns {Promise<{ contas: object[], totalDisponivel: number, totalCartoes: number }>} */
export const listarContas = async () => {
  const { data } = await api.get('/contas');
  return data;
};
