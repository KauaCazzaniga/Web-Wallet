// Serviço: investments
// Responsabilidade: wrapper axios para os endpoints de investimentos.
// Depende de: api.js (instância axios com JWT), extratos.js (cache dos meses)

import api from './api';
import { carregarMeses, limparExtratos } from './extratos';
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
// APORTE EM ATIVO
// ─────────────────────────────────────────────────────────────

/**
 * Registra um aporte em um ativo da carteira. Cria uma transferência
 * vinculada no extrato e recalcula o saldo derivado do ativo.
 * @param {string} id - id do investimento (ativo)
 * @param {number} valor - valor aportado (> 0)
 * @param {string} [competencia] - competência alvo 'YYYY-MM' (default: atual no backend)
 * @returns {Promise<object>} investimento atualizado
 */
export const aportarAtivo = async (id, valor, competencia) => {
  const body = { valor };
  if (competencia) body.competencia = competencia;
  const { data } = await api.patch(`/investments/${id}/aportar`, body);
  // O aporte vira lançamento: os extratos guardados ficaram velhos.
  limparExtratos();
  return data.investimento;
};

// ─────────────────────────────────────────────────────────────
// HISTÓRICO DE APORTES (LEDGER)
// ─────────────────────────────────────────────────────────────

/**
 * Aportes por competência lidos do **ledger** (transações `categoria: 'Investimentos'`),
 * que é a fonte da verdade — cobre aportes em ativos, inclusive
 * nos criados em meses anteriores. Não derivar aporte de `mesInicio`/`valor` do
 * ativo: `mesInicio` é o mês de criação do ativo, não o mês do aporte.
 *
 * Uma competência sem lançamentos devolve `transacoes: []` → aporte 0. Falha em um mês não derruba
 * a série nem vira zero: vem com `falhou` e o último valor conhecido, ou `null`. Usa o cache de
 * `services/extratos`.
 *
 * @param {string} competenciaFinal - competência mais recente da janela ("YYYY-MM")
 * @param {number} [meses]          - tamanho da janela
 * @returns {Promise<Array<{ competencia: string, aporte: number|null, porPessoa: Record<string, number>, falhou: boolean }>>} ordem cronológica
 */
export const obterAportesPorCompetencia = async (competenciaFinal, meses = MESES_EVOLUCAO) => {
  const competencias = competenciasRecentes(competenciaFinal, meses);
  if (competencias.length === 0) return [];

  return (await carregarMeses(competencias)).map(({ competencia, extrato, falhou }) => {
    const transacoes = extrato?.transacoes || [];
    const donos = [...new Set(transacoes.map((t) => t.usuario_id).filter(Boolean))];
    return {
      competencia, falhou, aporte: extrato ? somarAportes(transacoes) : null,
      porPessoa: Object.fromEntries(donos.map((id) => [id, somarAportes(transacoes.filter((t) => t.usuario_id === id))])),
    };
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
