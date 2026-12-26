// Util: investimentosUtils
// Responsabilidade: catálogos de UI e funções puras da aba Investimentos — formatação,
//   metadados de tipo de ativo e participação de ativo na carteira.
// Depende de: services/investments (enum de tipos válidos — fonte única do domínio)

import { TIPOS_INVESTIMENTO as TIPOS_VALIDOS } from '../../services/investments';

// ─────────────────────────────────────────────────────────────
// CATÁLOGOS DE UI
// ─────────────────────────────────────────────────────────────

/**
 * Aparência de cada tipo de ativo. As CHAVES vêm de `TIPOS_INVESTIMENTO` (services), que
 * espelha o enum do model — este mapa só acrescenta rótulo/ícone/cor. Se o backend ganhar
 * um tipo novo e ninguém acrescentar aqui, o teste de cobertura do catálogo quebra.
 */
const APARENCIA_TIPO = Object.freeze({
  CDB:        { label: 'CDB',            icone: '🏦',  cor: '#3b82f6' },
  LCI:        { label: 'LCI',            icone: '🏡',  cor: '#60a5fa' },
  LCA:        { label: 'LCA',            icone: '🌱',  cor: '#06b6d4' },
  Tesouro:    { label: 'Tesouro Direto', icone: '🏛️', cor: '#f59e0b' },
  'Poupança': { label: 'Poupança',       icone: '💰',  cor: '#84cc16' },
  'Ações':    { label: 'Ações',          icone: '📊',  cor: '#8b5cf6' },
  FII:        { label: 'FII',            icone: '🏢',  cor: '#ec4899' },
  Cripto:     { label: 'Cripto',         icone: '🪙',  cor: '#f97316' },
  Outro:      { label: 'Outro',          icone: '📦',  cor: '#94a3b8' },
});

/** Catálogo de tipos de ativo exibível — ordem e chaves ditadas pelo domínio. */
export const TIPOS_ATIVO = Object.freeze(
  TIPOS_VALIDOS.map((key) => Object.freeze({ key, ...(APARENCIA_TIPO[key] || APARENCIA_TIPO.Outro) })),
);

/** Fallback quando o ativo tem tipo desconhecido (dado legado). */
const TIPO_FALLBACK = Object.freeze({ key: 'Outro', ...APARENCIA_TIPO.Outro });

// ─────────────────────────────────────────────────────────────
// FORMATAÇÃO
// ─────────────────────────────────────────────────────────────

/** Moeda BRL — arredonda antes para nunca renderizar float cru. */
export const fmt = (valor) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
    .format(Math.round((Number(valor) || 0) * 100) / 100);

/** Percentual com uma casa: 33.333 → "33,3%". */
export const fmtPct = (valor) =>
  `${(Math.round((Number(valor) || 0) * 10) / 10).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;

/** Rótulo curto de mês/ano para a competência corrente: "ago 2026". */
export const fmtMesAno = (data = new Date()) =>
  new Intl.DateTimeFormat('pt-BR', { month: 'short', year: 'numeric' }).format(data).replace('.', '');

// ─────────────────────────────────────────────────────────────
// DOMÍNIO
// ─────────────────────────────────────────────────────────────

/**
 * Metadados de exibição de um tipo de ativo.
 * @param {string} key
 * @returns {{ key: string, label: string, icone: string, cor: string }}
 */
export function tipoInfo(key) {
  return TIPOS_ATIVO.find((t) => t.key === key) || TIPO_FALLBACK;
}

/**
 * Participação de um ativo no total da carteira, em 0..1.
 * Carteira zerada (ou total inválido) não gera divisão por zero — devolve 0.
 *
 * @param {number} valor
 * @param {number} total
 * @returns {number} fração entre 0 e 1
 */
export function participacao(valor, total) {
  const base = Number(total) || 0;
  if (base <= 0) return 0;
  const fracao = (Number(valor) || 0) / base;
  return Math.min(1, Math.max(0, fracao));
}

/**
 * Caminhos SVG da silhueta do patrimônio (sparkline do hero).
 *
 * Vive aqui, e não no componente, para ser testável sem renderizar SVG — jsdom não
 * calcula layout de SVG. Devolve `null` quando não há série suficiente para um traço.
 *
 * @param {number[]} valores - série cronológica (ex.: patrimônio por mês)
 * @param {{ largura?: number, altura?: number, margem?: number }} [opcoes]
 * @returns {{ linha: string, area: string }|null}
 */
export function caminhoSparkline(valores, { largura = 120, altura = 36, margem = 3 } = {}) {
  // Ponto ausente é descartado, nunca convertido em zero: `Number(null)` daria 0 e
  // desenharia um mergulho até a base que nunca existiu.
  const serie = (Array.isArray(valores) ? valores : [])
    .filter((valor) => valor !== null && valor !== undefined && valor !== '')
    .map((valor) => Number(valor))
    .filter((valor) => Number.isFinite(valor));

  if (serie.length < 2) return null;

  const maior = Math.max(...serie);
  const menor = Math.min(...serie);
  const amplitude = maior - menor;
  const alturaUtil = altura - margem * 2;
  const passo = largura / (serie.length - 1);

  const pontos = serie.map((valor, idx) => {
    const x = idx * passo;
    // Série constante desenha no meio da faixa em vez de dividir por zero.
    const proporcao = amplitude === 0 ? 0.5 : (valor - menor) / amplitude;
    const y = margem + (1 - proporcao) * alturaUtil;
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  });

  const linha = `M ${pontos.join(' L ')}`;
  return { linha, area: `${linha} L ${largura.toFixed(2)},${altura} L 0,${altura} Z` };
}
