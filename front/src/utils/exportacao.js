// Util: exportacao
// Responsabilidade: o conteúdo dos arquivos baixados em Configurações: planilha (CSV) e cópia completa (JSON).
// Depende de: utils/movimentos, utils/relatorio, utils/transaction, utils/categorizador, constants/gastosFixos

import { LIMITE_DO_MES } from '../components/dashboard/dashboardUtils';
import { GASTOS_FIXOS_PREFIX, labelCategoria } from '../constants/gastosFixos';
import { resolverCategoria } from './categorizador';
import { rotuloTipo } from './movimentos';
import { somarMeses } from './relatorio';
import { dataCivil } from './transaction';

/** Meses de `de` até `ate`, com os dois. */
export const mesesEntre = (de, ate) => {
  const meses = [];
  for (let mes = de; mes <= ate; mes = somarMeses(mes, 1)) meses.push(mes);
  return meses;
};

/**
 * Texto dentro de uma célula. A descrição vem do banco e de quem fez o Pix: começando com =, +, - ou @,
 * a planilha a executaria como fórmula. O apóstrofo faz com que ela seja lida como texto.
 */
const celula = (texto) => {
  const limpo = String(texto ?? '').replace(/[\r\n]+/g, ' ');
  const seguro = /^\s*[=+\-@\t]/.test(limpo) ? `'${limpo}` : limpo;
  return `"${seguro.replace(/"/g, '""')}"`;
};

/**
 * Planilha com os lançamentos, separada por ponto e vírgula e com vírgula nos centavos, como o Excel em
 * português espera.
 * @param {object[]} transacoes - com `competencia`
 * @param {(id: string) => string} nomeDe - nome de quem lançou
 */
export const montarCsv = (transacoes, nomeDe) => {
  const linhas = [
    ['Data', 'Mês', 'Descrição', 'Valor (R$)', 'Tipo', 'Categoria', 'De quem'].map(celula),
    ...transacoes.map((t) => [
      dataCivil(t.data || t.data_hora) || '',
      t.competencia,
      celula(t.descricao),
      String(Math.round((Number(t.valor) || 0) * 100) / 100).replace('.', ','),
      celula(rotuloTipo(t)),
      celula(labelCategoria(resolverCategoria(t.categoria)) || ''),
      celula(nomeDe(t.usuario_id)),
    ]),
  ];
  // O BOM faz o Excel abrir os acentos certos.
  return `\uFEFF${linhas.map((l) => l.join(';')).join('\r\n')}`;
};

/** Cópia completa. O limite único do mês sai em `limiteDoMes`, fora de `metas`. */
export const montarCopia = ({ de, ate, transacoes, limites, investimentos, assinaturas, categorias, agora = new Date() }) => {
  const { [LIMITE_DO_MES]: limiteDoMes = null, ...porCategoria } = limites;
  const fixas = Object.entries(porCategoria).filter(([c]) => c.startsWith(GASTOS_FIXOS_PREFIX));
  return {
    exportedAt: agora.toISOString(),
    periodo: { de, ate },
    transacoes: transacoes.map((t) => ({ ...t, categoria: resolverCategoria(t.categoria) })),
    limiteDoMes,
    metas: Object.fromEntries(Object.entries(porCategoria).filter(([c]) => !c.startsWith(GASTOS_FIXOS_PREFIX))),
    gastosFixosMetas: Object.fromEntries(fixas.map(([c, valor]) => [c.slice(GASTOS_FIXOS_PREFIX.length), valor])),
    investimentos,
    assinaturas,
    categorias: categorias.map(({ label, icon }) => ({ nome: label, icone: icon })),
  };
};
