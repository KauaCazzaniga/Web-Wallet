// Serviço: investments
// Responsabilidade: wrapper axios para os endpoints de investimentos e cofrinhos.
//   Normaliza os campos da API para o formato usado nos componentes.
// Depende de: api.js (instância axios com JWT)

import api from './api';
import { somarAportes, competenciasRecentes, MESES_EVOLUCAO } from '../utils/aportes';

// ─────────────────────────────────────────────────────────────
// CONSTANTES
// ─────────────────────────────────────────────────────────────

/**
 * Tipos genéricos de ativo válidos — espelha o enum `TIPOS_VALIDOS` do
 * model `back/src/models/Investment.js`. Fonte única no frontend para
 * o seletor de destino de investimento.
 * @type {readonly string[]}
 */
export const TIPOS_INVESTIMENTO = Object.freeze([
  'CDB', 'LCI', 'LCA', 'Tesouro', 'Poupança', 'Ações', 'FII', 'Cripto', 'Outro',
]);

// ─────────────────────────────────────────────────────────────
// NORMALIZAÇÃO
// ─────────────────────────────────────────────────────────────

/**
 * A API retorna { valorMeta, valorAtual, progresso, concluido }.
 * O componente usa { meta, atual } — normaliza aqui para não vazar
 * a nomenclatura interna do backend para dentro dos componentes.
 * @param {object} goal - resposta bruta da API
 * @returns {object}
 */
const normalizarCofrinho = (goal) => ({
  id:        goal.id,
  nome:      goal.nome,
  icone:     goal.icone,
  cor:       goal.cor,
  meta:      goal.valorMeta,
  atual:     goal.valorAtual,
  prazo:     goal.prazo ?? null,
  progresso: goal.progresso,
  concluido: goal.concluido,
});

// ─────────────────────────────────────────────────────────────
// INVESTIMENTOS
// ─────────────────────────────────────────────────────────────

/**
 * Lista todos os investimentos ativos do usuário.
 * @returns {Promise<{ investimentos: object[], resumo: object }>}
 */
export const listarInvestimentos = async () => {
  const { data } = await api.get('/investments');
  return data;
};

/**
 * Cria um novo investimento.
 * @param {{ tipo, nome, taxa, valor, rendimento, mesInicio }} payload
 * @returns {Promise<object>} investimento criado
 */
export const criarInvestimento = async (payload) => {
  const { data } = await api.post('/investments', payload);
  return data.investimento;
};

/**
 * Atualiza campos de um investimento (partial update).
 * @param {string} id
 * @param {object} payload
 * @returns {Promise<object>} investimento atualizado
 */
export const atualizarInvestimento = async (id, payload) => {
  const { data } = await api.put(`/investments/${id}`, payload);
  return data.investimento;
};

/**
 * Remove (soft-delete) um investimento.
 * @param {string} id
 * @returns {Promise<void>}
 */
export const removerInvestimento = async (id) => {
  await api.delete(`/investments/${id}`);
};

// ─────────────────────────────────────────────────────────────
// COFRINHOS
// ─────────────────────────────────────────────────────────────

/**
 * Lista todos os cofrinhos ativos do usuário.
 * @returns {Promise<{ cofrinhos: object[], resumo: object }>}
 */
export const listarCofrinhos = async () => {
  const { data } = await api.get('/investments/goals');
  return {
    cofrinhos: data.cofrinhos.map(normalizarCofrinho),
    resumo: data.resumo,
  };
};

/**
 * Cria um novo cofrinho.
 * @param {{ nome, icone, cor, valorMeta, prazo }} payload
 * @returns {Promise<object>} cofrinho criado (normalizado)
 */
export const criarCofrinho = async (payload) => {
  const { data } = await api.post('/investments/goals', {
    ...payload,
    valorMeta: payload.meta ?? payload.valorMeta,
  });
  return normalizarCofrinho(data.cofrinho);
};

/**
 * Atualiza metadados de um cofrinho.
 * @param {string} id
 * @param {object} payload
 * @returns {Promise<object>} cofrinho atualizado (normalizado)
 */
export const atualizarCofrinho = async (id, payload) => {
  const { data } = await api.put(`/investments/goals/${id}`, {
    ...payload,
    valorMeta: payload.meta ?? payload.valorMeta,
  });
  return normalizarCofrinho(data.cofrinho);
};

/**
 * Deposita ou retira valor de um cofrinho.
 * Valor positivo = depósito. Valor negativo = retirada.
 * Cria uma transação vinculada no fluxo de caixa na competência informada
 * (despesa para depósito, receita para saque). Se `competencia` for omitida,
 * o backend usa a competência atual — mantém compatibilidade com chamadas antigas.
 * @param {string} id
 * @param {number} valor
 * @param {string} [competencia] - competência alvo no formato 'YYYY-MM' (opcional)
 * @returns {Promise<object>} cofrinho atualizado (normalizado)
 */
export const depositarCofrinho = async (id, valor, competencia) => {
  const body = { valor };
  if (competencia) body.competencia = competencia;
  const { data } = await api.patch(`/investments/goals/${id}/depositar`, body);
  return normalizarCofrinho(data.cofrinho);
};

/**
 * Remove (soft-delete) um cofrinho.
 * @param {string} id
 * @returns {Promise<void>}
 */
export const removerCofrinho = async (id) => {
  await api.delete(`/investments/goals/${id}`);
};

// ─────────────────────────────────────────────────────────────
// APORTE EM ATIVO
// ─────────────────────────────────────────────────────────────

/**
 * Registra um aporte em um ativo da carteira. Cria uma transação `despesa`
 * vinculada no fluxo de caixa e recalcula o saldo derivado do ativo.
 * @param {string} id - id do investimento (ativo)
 * @param {number} valor - valor aportado (> 0)
 * @param {string} [competencia] - competência alvo 'YYYY-MM' (default: atual no backend)
 * @returns {Promise<object>} investimento atualizado
 */
export const aportarAtivo = async (id, valor, competencia) => {
  const body = { valor };
  if (competencia) body.competencia = competencia;
  const { data } = await api.patch(`/investments/${id}/aportar`, body);
  return data.investimento;
};

// ─────────────────────────────────────────────────────────────
// HISTÓRICO DE APORTES (LEDGER)
// ─────────────────────────────────────────────────────────────

/**
 * Aportes por competência lidos do **ledger** (transações `categoria: 'Investimentos'`),
 * que é a fonte da verdade — cobre aportes em ativo E depósitos em cofrinho, inclusive
 * em destinos criados em meses anteriores. Não derivar aporte de `mesInicio`/`valor` do
 * ativo: `mesInicio` é o mês de criação do ativo, não o mês do aporte.
 *
 * Uma competência sem carteira devolve extrato virtual (`transacoes: []`) → aporte 0.
 * Falha em um mês isolado não derruba a série (`allSettled` → aquele mês vira 0).
 *
 * @param {string} competenciaFinal - competência mais recente da janela ("YYYY-MM")
 * @param {number} [meses]          - tamanho da janela
 * @returns {Promise<Array<{ competencia: string, aporte: number }>>} ordem cronológica
 */
export const obterAportesPorCompetencia = async (competenciaFinal, meses = MESES_EVOLUCAO) => {
  const competencias = competenciasRecentes(competenciaFinal, meses);
  if (competencias.length === 0) return [];

  const respostas = await Promise.allSettled(
    competencias.map((competencia) => api.get(`/wallet/extrato/${competencia}`)),
  );

  return competencias.map((competencia, idx) => {
    const resposta = respostas[idx];
    const transacoes = resposta.status === 'fulfilled' ? (resposta.value.data?.transacoes || []) : [];
    return { competencia, aporte: somarAportes(transacoes) };
  });
};

// ─────────────────────────────────────────────────────────────
// CONFIGURAÇÃO DE INVESTIMENTO (META MENSAL)
// ─────────────────────────────────────────────────────────────

/**
 * Obtém a configuração de meta de investimento do usuário.
 * @returns {Promise<{ rendaMensal: number, percentualSugestao: number, sugestaoMensal: number }>}
 */
export const obterConfigInvestimento = async () => {
  const { data } = await api.get('/investments/config');
  return data;
};

/**
 * Salva a configuração de meta de investimento do usuário.
 * @param {{ rendaMensal?: number, percentualSugestao?: number }} payload
 * @returns {Promise<{ rendaMensal: number, percentualSugestao: number, sugestaoMensal: number }>}
 */
export const salvarConfigInvestimento = async (payload) => {
  const { data } = await api.put('/investments/config', payload);
  return data;
};
