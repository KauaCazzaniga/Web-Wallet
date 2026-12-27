// Util: relatorio
// Responsabilidade: as contas da tela Relatórios: quanto, em quê e quem, por mês e no período, e a
//   comparação de um mês com o anterior.
// Depende de: utils/mes (divisão e categorias), utils/movimentos

import { dividirGastos, montarCategorias, montarEhDe } from './mes';
import { calcularTotais } from './movimentos';

const centavos = (v) => Math.round((Number(v) || 0) * 100) / 100;

/** "YYYY-MM" deslocado em `n` meses. */
export const somarMeses = (mes, n) => {
  const [a, m] = mes.split('-').map(Number);
  const d = new Date(a, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

/** Os `n` meses que terminam em `fim`, do mais antigo para o mais recente. */
export const mesesAte = (fim, n) => Array.from({ length: n }, (_, i) => somarMeses(fim, i - n + 1));

const nomeLongo = (mes) => {
  const [a, m] = mes.split('-').map(Number);
  return new Date(a, m - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
};
/** Lista de meses para uma frase: "janeiro de 2026 e março de 2026". */
export const listarNomesDeMeses = (meses = []) =>
  new Intl.ListFormat('pt-BR', { type: 'conjunction' }).format(meses.map(nomeLongo));

const curto = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
/** Dinheiro abreviado, só para eixo e topo de coluna: "R$ 1,2 mil". */
export const valorCurto = (valor) => `R$ ${curto.format(Math.round(Number(valor) || 0))}`;

/** Marcas do eixo, em números redondos: [0, 2000, 4000, 6000]. A última é o topo do gráfico. */
export const marcasDoEixo = (maior) => {
  if (!(maior > 0)) return [0, 100];
  const bruto = maior / 3;
  const base = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].map((f) => f * base).find((p) => p >= bruto);
  return Array.from({ length: Math.ceil(maior / passo) + 1 }, (_, i) => Math.round(i * passo * 100) / 100);
};

/**
 * Quanto um valor mudou em relação ao de antes.
 * @returns {{ valor: number, percentual: number|null }|null} null sem base; `percentual` null quando a base
 *   é zero ou negativa (mês com mais estorno do que gasto)
 */
export const comparar = (agora, antes) => (antes === null || antes === undefined ? null : {
  valor: centavos(agora - antes),
  percentual: antes > 0 ? Math.round(((agora - antes) / antes) * 100) : null,
});

/**
 * O relatório inteiro, pronto para a tela.
 * @param {object} p
 * @param {Array<{ competencia: string, extrato: object|null }>} p.meses - de `carregarMeses`, em ordem
 * @param {object[]} p.contas
 * @param {object[]} p.pessoas
 * @param {string} p.filtro - id da pessoa, ou '' para os dois
 * @param {string} p.hoje   - "YYYY-MM-DD"
 * @param {string[]} [p.ocultas]
 * @returns {{ linhas: object[], total: object, media: number|null }} `linhas` começa no primeiro mês com
 *   lançamento; cada uma traz `gasto`, `receita`,
 *   `resultado`, `casa`, `so`, `pago`, `categorias`, `emCurso` e `mudanca` (contra o mês anterior). Mês que não
 *   carregou vem com `semDados` e fica fora dos totais, da média e da comparação do seguinte
 */
export const montarRelatorio = ({ meses, contas, pessoas, filtro, hoje, ocultas = [] }) => {
  const ehDe = montarEhDe(filtro, contas);
  const resumir = (transacoes) => {
    const { total, casa, so, pago } = dividirGastos({ transacoes, contas, pessoas });
    const receita = centavos(calcularTotais(transacoes).receitas);
    return { gasto: total, casa, so, pago, receita, resultado: centavos(receita - total), categorias: montarCategorias({ transacoes, ocultas }) };
  };
  const doMes = new Map(meses.map(({ competencia, extrato }) => [competencia, extrato && extrato.transacoes.filter(ehDe)]));

  const linhas = meses.map(({ competencia: mes }) => {
    const transacoes = doMes.get(mes);
    return transacoes
      ? { mes, emCurso: mes === hoje.slice(0, 7), vazio: transacoes.length === 0, ...resumir(transacoes) }
      : { mes, semDados: true };
  });
  linhas.forEach((linha, i) => {
    const anterior = linhas[i - 1];
    // Mês em curso contra mês inteiro sempre pareceria economia. Antes do primeiro lançamento não há o que comparar.
    const comparavel = anterior && !anterior.semDados && !anterior.vazio && !linha.semDados && !linha.emCurso;
    linha.mudanca = comparavel ? comparar(linha.gasto, anterior.gasto) : null;
    if (comparavel) {
      const antes = Object.fromEntries(anterior.categorias.map((c) => [c.chave, c.gasto]));
      linha.categorias = linha.categorias.map((c) => ({ ...c, mudanca: comparar(c.gasto, antes[c.chave] ?? 0) }));
    }
  });

  // A média vale para mês fechado, a partir do primeiro com lançamento: quem começou agora não a vê encolher.
  // Mês que falhou antes dele continua à vista, porque pode ter tido gasto.
  const primeiro = linhas.findIndex((l) => l.semDados || !l.vazio);
  const visiveis = primeiro < 0 ? linhas : linhas.slice(primeiro);
  const comeco = visiveis.findIndex((l) => !l.semDados && !l.vazio);
  const fechados = comeco < 0 ? [] : visiveis.slice(comeco).filter((l) => !l.semDados && !l.emCurso);
  return {
    linhas: visiveis,
    total: resumir([...doMes.values()].flatMap((t) => t || [])),
    media: fechados.length ? centavos(fechados.reduce((s, l) => s + l.gasto, 0) / fechados.length) : null,
  };
};
