// Util: aportes
// Responsabilidade: derivar aportes de investimento a partir do ledger — as transações
//   com categoria 'Investimentos' são a única fonte da verdade (Abordagem A). Nenhum
//   consumidor deve inferir aporte de metadados do ativo (`mesInicio`, `valor`).
// Depende de: utils/movimentos (direcaoDe)

import { direcaoDe } from './movimentos';

/** Categoria de primeira classe que marca uma transação como aporte de investimento. */
export const CATEGORIA_INVESTIMENTO = 'Investimentos';

/** Quantos meses de aporte a tela Investimentos mostra. */
export const MESES_EVOLUCAO = 6;

const COMPETENCIA_REGEX = /^\d{4}-\d{2}$/;

/** Arredonda para 2 casas antes de qualquer exibição/soma monetária. */
const roundTo = (valor) => Math.round((Number(valor) || 0) * 100) / 100;

/**
 * Contribuição de uma transação para o saldo investido, com o sinal da convenção §3.1:
 * dinheiro que sai da conta entra no destino (+) e dinheiro que volta é saque (−). Hoje o
 * aporte é uma transferência com `direcao`; o formato antigo (`despesa`/`receita`) dá o
 * mesmo sinal. Sem direção conhecida contribui 0, em vez de virar saque. Transações de outra categoria ou soft-deletadas contribuem 0.
 *
 * @param {{ categoria?: string, tipo?: string, direcao?: string, valor?: number, deletadoEm?: * }} transacao
 * @returns {number}
 */
export function contribuicaoAporte(transacao) {
  if (!transacao || transacao.categoria !== CATEGORIA_INVESTIMENTO) return 0;
  if (transacao.deletadoEm) return 0;
  const valor = Number(transacao.valor) || 0;
  const direcao = direcaoDe(transacao);
  if (direcao === 'saida') return valor;
  return direcao === 'entrada' ? -valor : 0;
}

/**
 * Soma líquida dos aportes de uma lista de transações (depósitos − saques).
 * É o valor de "Aporte do Mês" quando recebe as transações de uma competência.
 *
 * @param {Array<object>} transacoes
 * @returns {number}
 */
export function somarAportes(transacoes) {
  if (!Array.isArray(transacoes)) return 0;
  return roundTo(transacoes.reduce((total, transacao) => total + contribuicaoAporte(transacao), 0));
}

/**
 * Janela de competências "YYYY-MM" em ordem cronológica terminando em `competenciaFinal`.
 * Ex.: ('2026-03', 3) → ['2026-01', '2026-02', '2026-03'].
 *
 * @param {string} competenciaFinal - competência mais recente da janela
 * @param {number} [quantidade]     - número de meses
 * @returns {string[]}
 */
export function competenciasRecentes(competenciaFinal, quantidade = MESES_EVOLUCAO) {
  if (!COMPETENCIA_REGEX.test(String(competenciaFinal || ''))) return [];
  const total = Math.max(0, Math.floor(Number(quantidade) || 0));
  const [ano, mes] = String(competenciaFinal).split('-').map(Number);

  const competencias = [];
  for (let offset = total - 1; offset >= 0; offset--) {
    const data = new Date(ano, mes - 1 - offset, 1);
    competencias.push(`${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}`);
  }
  return competencias;
}

/**
 * Rótulo curto de uma competência para eixo de gráfico: '2026-08' → 'ago 26'.
 * @param {string} competencia
 * @returns {string}
 */
export function rotularCompetencia(competencia) {
  if (!COMPETENCIA_REGEX.test(String(competencia || ''))) return String(competencia || '');
  const [ano, mes] = String(competencia).split('-').map(Number);
  // O ICU pt-BR devolve "ago. de 26"; o eixo do gráfico é estreito, então tira o ponto
  // da abreviação e a preposição, deixando "ago 26".
  return new Intl.DateTimeFormat('pt-BR', { month: 'short', year: '2-digit' })
    .format(new Date(ano, mes - 1, 1))
    .replace('.', '')
    .replace(' de ', ' ');
}

/**
 * Sequência de meses seguidos com aporte — o gancho de "voltar todo mês".
 *
 * Conta de trás para frente a partir do mês mais recente da janela. Se o mês corrente
 * ainda não teve aporte, a sequência anterior **não** é zerada: ela é reportada com
 * `emRisco`, porque o mês em curso ainda pode receber aporte — zerar no dia 1º puniria
 * quem está em dia.
 *
 * *Limitação conhecida:* a janela do ledger é de 6 meses, então a contagem satura
 * (`saturada: true`) quando todos os meses lidos têm aporte. Sequência real mais longa
 * exige endpoint dedicado no backend — não N requests no cliente.
 *
 * Mês que não pôde ser lido (`aporte: null`) não é mês sem aporte: a contagem para nele e vem
 * com `incompleta`, em vez de dizer que a sequência acabou.
 *
 * @param {Array<{ competencia: string, aporte: number }>} serie - ordem cronológica
 * @returns {{ meses: number, saturada: boolean, emRisco: boolean, incompleta: boolean }}
 */
export function sequenciaDeAportes(serie) {
  if (!Array.isArray(serie) || serie.length === 0) {
    return { meses: 0, saturada: false, emRisco: false, incompleta: false };
  }

  const ultimoIdx = serie.length - 1;
  const mesCorrenteDesconhecido = serie[ultimoIdx].aporte === null;
  const mesCorrenteAportou = (Number(serie[ultimoIdx].aporte) || 0) > 0;
  const inicio = mesCorrenteAportou ? ultimoIdx : ultimoIdx - 1;

  let meses = 0;
  let incompleta = mesCorrenteDesconhecido;
  for (let idx = inicio; idx >= 0; idx--) {
    if (serie[idx].aporte === null) { incompleta = true; break; }
    if ((Number(serie[idx].aporte) || 0) <= 0) break;
    meses++;
  }

  return {
    meses,
    // Saturou quando a contagem consumiu toda a janela disponível para ela.
    saturada: meses > 0 && meses === (mesCorrenteAportou ? serie.length : serie.length - 1),
    emRisco: meses > 0 && !mesCorrenteAportou && !mesCorrenteDesconhecido,
    incompleta,
  };
}
