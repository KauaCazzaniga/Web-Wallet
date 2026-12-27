// Utilitários compartilhados do Dashboard
// Funções puras, constantes e helpers — sem imports de React

import { resolverGastoFixo } from '../../constants/gastosFixos';
import { resolverCategoria } from '../../utils/categorizador';
import { CATEGORIA_INVESTIMENTO } from '../../utils/aportes';
import { CATEGORIA_TRANSFERENCIA, valorComoDespesa } from '../../utils/movimentos';
import { dataCivil } from '../../utils/transaction';

// ── Constantes ────────────────────────────────────────────────
export const ITEMS_POR_PAGINA = 15;

export const EMPTY_RESUMO_MES = {
  saldo_inicial: 0,
  total_receitas: 0,
  total_despesas: 0,
  resultado: 0,
  saldo_atual: 0,
};

export const EMPTY_IMPORT_STATE = {
  banco: null,
  periodo: { inicio: null, fim: null },
  transacoes: [],
  total_transacoes: 0,
  observacoes: null,
};

export const CAT_ICONS = {
  'Alimentação': '🍔',
  'Transporte': '🚗',
  'Lazer': '🎉',
  'Saúde': '💊',
  'Compras': '🛍️',
  'Vestuário': '👕',
  'Casa': '🏠',
  'Educação': '🎓',
  'Pet': '🐾',
  'Serviços': '🛠️',
  'Seguros': '🛡️',
  'Impostos e Taxas': '🧾',
  'Salário': '💰',
  'Investimentos': '📈',
  'Outros': '📦',
  'Assinaturas Online': '📱',
};
export const CATS = Object.keys(CAT_ICONS);

/**
 * Ícone da categoria `Transferência`. Fica fora de `CATS`/`CAT_ICONS` de propósito: ela só
 * vale junto do tipo transferência, então não pode aparecer na Nova Transação (viraria
 * despesa) nem entre as categorias editáveis das Configurações.
 */
export const ICONE_TRANSFERENCIA = '🔁';

/**
 * Chave do limite único do mês da casa, guardada junto dos limites por categoria: assim ela herda o mês
 * anterior como eles (RP-13). Não é categoria e nunca aparece como uma.
 */
export const LIMITE_DO_MES = '__total__';

/**
 * Uma categoria entra no orçamento mensal e na quebra por categoria de gasto?
 *
 * `Investimentos` **não**: aporte é transferência de patrimônio (o dinheiro continua sendo
 * do usuário), não consumo. Contá-lo inflaria o gasto do mês e faria o orçamento estourar
 * quanto mais a pessoa investe. O acompanhamento do aporte é a meta de investimento
 * (`MetaInvestimentoCard`), não um limite de gasto.
 *
 * `Transferência` também não: o dinheiro só trocou de conta.
 *
 * `Investimentos` continua em `CATS`/`CAT_ICONS` de propósito — precisa ser selecionável ao lançar a
 * transação, senão o `SeletorDestinoInvestimento` nunca aparece.
 *
 * @param {*} categoria
 * @returns {boolean}
 */
export const ehCategoriaDeGasto = (categoria) =>
  ![CATEGORIA_INVESTIMENTO, CATEGORIA_TRANSFERENCIA].includes(String(categoria ?? ''));

/**
 * Gasto do mês por categoria, já com as regras de agrupamento do orçamento:
 * assinaturas colapsam em "Assinaturas Online", estornos abatem e aportes ficam de fora.
 *
 * @param {Array<{tipo?: string, categoria?: string, valor?: number}>} transacoes
 * @returns {Record<string, number>}
 */
export const agregarGastosPorCategoria = (transacoes) => {
  const result = {};
  if (!Array.isArray(transacoes)) return result;
  transacoes.forEach((t) => {
    if (t?.tipo !== 'despesa' || !ehCategoriaDeGasto(t.categoria)) return;
    const cat = String(t.categoria || '').startsWith('assinaturas.')
      ? 'Assinaturas Online'
      : t.categoria;
    result[cat] = (result[cat] || 0) + valorComoDespesa(t);
  });
  return result;
};

/**
 * Total de despesa que o orçamento mensal cobre. Transferências já ficam de fora pelo tipo;
 * o filtro de categoria cobre aportes no formato antigo, gravados como despesa.
 *
 * @param {Array<{tipo?: string, categoria?: string, valor?: number}>} transacoes
 * @returns {number}
 */
export const somarDespesasOrcaveis = (transacoes) => {
  if (!Array.isArray(transacoes)) return 0;
  return transacoes
    .filter((t) => t?.tipo === 'despesa' && ehCategoriaDeGasto(t.categoria))
    .reduce((acc, t) => acc + valorComoDespesa(t), 0);
};

/**
 * Limites na mesma forma dos gastos: sem Investimentos (que já pôde ter meta) e com as metas de
 * `assinaturas.*` somadas em "Assinaturas Online".
 * @param {Record<string, number>|null} limites - como vêm do servidor
 * @returns {Record<string, number>}
 */
export const limitesOrcaveis = (limites) => {
  const result = {};
  Object.entries(limites || {}).forEach(([categoria, valor]) => {
    if (!ehCategoriaDeGasto(categoria) || categoria === LIMITE_DO_MES) return;
    const cat = categoria.startsWith('assinaturas.') ? 'Assinaturas Online' : categoria;
    result[cat] = (result[cat] || 0) + Number(valor || 0);
  });
  return result;
};

/** Categorias de renda: um gasto nelas é engano de classificação e não ganha linha própria. */
const SEM_LINHA_PROPRIA = ['Salário', 'Receita'];

/**
 * Divide a quebra por categoria de modo que a soma das linhas seja sempre o total de despesas: o que
 * está oculto, ou não tem linha própria, vai somado em `semLinha`.
 *
 * @param {object} p
 * @param {Record<string, number>} p.gastos  - de `agregarGastosPorCategoria`
 * @param {Record<string, number>} p.limites - de `limitesOrcaveis`
 * @param {string[]} p.ocultas               - categorias padrão ocultas
 * @param {string[]} p.fixas                 - `gastos_fixos.*` com linha no grupo de gastos fixos
 * @param {string[]} p.personalizadas        - com linha no grupo de personalizados
 * @returns {{ comLinha: string[], semLinha: { gasto: number, meta: number, categorias: string[] } }}
 */
export const montarQuebra = ({ gastos, limites, ocultas = [], fixas = [], personalizadas = [] }) => {
  const agrupadas = new Set([...fixas, ...personalizadas]);
  const restantes = [...new Set([...Object.keys(gastos), ...Object.keys(limites)])].filter((c) => !agrupadas.has(c));
  const temLinha = (c) =>
    !ocultas.includes(c) && !SEM_LINHA_PROPRIA.includes(c) && !c.startsWith('gastos_fixos.');

  const comLinha = restantes.filter(temLinha);
  const semLinha = { gasto: 0, meta: 0, categorias: [] };
  restantes.filter((c) => !temLinha(c)).forEach((c) => {
    if (!gastos[c] && !limites[c]) return;
    semLinha.gasto += Number(gastos[c] || 0);
    semLinha.meta += Number(limites[c] || 0);
    semLinha.categorias.push(c);
  });
  return { comLinha, semLinha };
};

// ── Formatação ────────────────────────────────────────────────
export const fmt = (v) =>
  Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 });

export const fmtCurrency = (v) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(v || 0));

export const formatarCompetencia = (comp) => {
  const [y, m] = String(comp).split('-').map(Number);
  const d = new Date(y, m - 1, 1);
  const s = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(d);
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export const competenciaHoje = () => {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`;
};

/** Hoje em "YYYY-MM-DD", no fuso de quem usa. */
export const diaHoje = () => `${competenciaHoje()}-${String(new Date().getDate()).padStart(2, '0')}`;

/**
 * Data sugerida ao lançar com um mês aberto: hoje no mês atual; num mês passado, o mesmo dia dele (ou o
 * último, se for mais curto). Mês futuro não recebe lançamento e cai em hoje.
 * @param {string} competencia - "YYYY-MM"
 * @returns {string} "YYYY-MM-DD"
 */
export const dataSugerida = (competencia) => {
  if (competencia >= competenciaHoje()) return diaHoje();
  const [ano, mes] = competencia.split('-').map(Number);
  const dia = Math.min(new Date().getDate(), new Date(ano, mes, 0).getDate());
  return `${competencia}-${String(dia).padStart(2, '0')}`;
};

// ── Datas ─────────────────────────────────────────────────────
export const parseDate = (raw) => {
  if (!raw) return null;
  // Meia-noite UTC é data sem hora: lida no fuso local cairia no dia anterior.
  if (/T00:00:00(\.0+)?Z$/.test(String(raw))) return parseDate(dataCivil(raw));
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(raw))) {
    const [y, m, d] = String(raw).split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  const d1 = new Date(raw);
  if (!isNaN(d1.getTime())) return d1;
  const parts = String(raw).split('/');
  if (parts.length === 3) {
    const [d, m, y] = parts;
    const d2 = new Date(`${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`);
    if (!isNaN(d2.getTime())) return d2;
  }
  return null;
};

export const getTransactionRawDate = (tx) =>
  tx?.data || tx?.data_hora || tx?.createdAt || tx?.date || tx?.importedAt || null;

export const getTransactionCompetencia = (tx) => {
  if (tx?.competencia) return tx.competencia;
  const raw = String(getTransactionRawDate(tx) || '');
  return raw.length >= 7 ? raw.slice(0, 7) : null;
};

export const sortTransactionsByDateDesc = (a, b) => {
  const ta = parseDate(getTransactionRawDate(a))?.getTime() || 0;
  const tb = parseDate(getTransactionRawDate(b))?.getTime() || 0;
  return tb - ta;
};

// ── Categoria ─────────────────────────────────────────────────
export const resolveCatDisplay = (cat) => {
  const fixo = resolverGastoFixo(cat);
  if (fixo) return { label: fixo.label, icon: fixo.icon };
  if (cat === CATEGORIA_TRANSFERENCIA) return { label: cat, icon: ICONE_TRANSFERENCIA };
  const resolved = resolverCategoria(cat);
  return { label: resolved, icon: CAT_ICONS[resolved] || '📦' };
};
