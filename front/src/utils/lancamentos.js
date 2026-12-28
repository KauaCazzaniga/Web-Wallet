// Util: lancamentos
// Responsabilidade: a lista de lançamentos: agrupar por dia, buscar e filtrar, e o valor com sinal.
// Depende de: utils/movimentos, utils/transaction, utils/mes, dashboard/dashboardUtils

import { fmtCurrency, resolveCatDisplay } from '../components/dashboard/dashboardUtils';
import { normalizarDescricao } from './categorizador';
import { grupoDaCategoria, montarEhDe } from './mes';
import { direcaoDe, ehDespesa, ehReceita, ehTransferencia, rotuloTipo } from './movimentos';
import { dataCivil } from './transaction';

const dataLocal = (dia) => { const [a, m, d] = dia.split('-').map(Number); return new Date(a, m - 1, d); };
const vespera = (dia) => {
  const d = dataLocal(dia);
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** "quinta", "sábado": sem o "-feira", como se fala. */
export const diaDaSemana = (dia) =>
  dataLocal(dia).toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', '');

/** "24 de dezembro", com o ano só quando não é o de hoje. */
export const diaPorExtenso = (dia, hoje) => dataLocal(dia).toLocaleDateString('pt-BR', {
  day: 'numeric', month: 'long', ...(hoje && dia.slice(0, 4) !== hoje.slice(0, 4) ? { year: 'numeric' } : {}),
});

/** "Hoje, sábado", "Ontem, sexta" ou "24 de dezembro, quinta". */
export const tituloDoDia = (dia, hoje) => {
  if (!dia) return 'Sem data';
  const nome = dia === hoje ? 'Hoje' : dia === vespera(hoje) ? 'Ontem' : diaPorExtenso(dia, hoje);
  return `${nome}, ${diaDaSemana(dia)}`;
};

/**
 * @param {object[]} lancamentos
 * @returns {Array<{ dia: string|null, itens: object[] }>} do dia mais recente para o mais antigo
 */
export const agruparPorDia = (lancamentos) => {
  const grupos = new Map();
  (lancamentos || []).forEach((l) => {
    const dia = dataCivil(l.data_hora || l.data);
    if (!grupos.has(dia)) grupos.set(dia, []);
    grupos.get(dia).push(l);
  });
  return [...grupos].map(([dia, itens]) => ({ dia, itens }))
    .sort((a, b) => String(b.dia || '').localeCompare(String(a.dia || '')));
};

/**
 * O que saiu e o que entrou de verdade: transferência entre contas e pagamento de fatura não são nenhum dos dois.
 * A devolução de um gasto fica com as saídas, para a soma da lista ser o gasto do mês (RP-20).
 */
const DA_NATUREZA = { saida: ehDespesa, entrada: ehReceita };

/**
 * @param {object[]} lancamentos
 * @param {{ busca?: string, natureza?: 'saida'|'entrada'|'', pessoa?: string, categoria?: string, conta?: string }}
 *   filtros - vazio não filtra. `categoria` é um grupo da tela Mês (utils/mes) ou uma categoria; `conta`, um ID ou "sem"
 * @param {{ contas?: object[], ocultas?: string[] }} contexto
 */
export const filtrarLancamentos = (lancamentos, { busca = '', natureza = '', pessoa = '', categoria = '', conta = '' } = {}, { contas = [], ocultas = [] } = {}) => {
  const ehDe = montarEhDe(pessoa, contas);
  const termo = normalizarDescricao(busca);
  return (lancamentos || []).filter((l) => {
    if (!ehDe(l)) return false;
    if (natureza && !DA_NATUREZA[natureza]?.(l)) return false;
    if (categoria && l.categoria !== categoria && (!ehDespesa(l) || grupoDaCategoria(l.categoria, ocultas) !== categoria)) return false;
    if (conta && (conta === 'sem' ? l.contaId : String(l.contaId) !== conta)) return false;
    if (!termo) return true;
    return normalizarDescricao(`${l.descricao} ${resolveCatDisplay(l.categoria).label}`).includes(termo);
  });
};

/** Valor com sinal: "+" entra, "−" sai. Transferência não tem sinal, porque não muda o resultado. */
export const valorComSinal = (l) => {
  const valor = fmtCurrency(Math.abs(Number(l.valor) || 0));
  if (ehTransferencia(l)) return valor;
  return `${direcaoDe(l) === 'entrada' ? '+' : '−'} ${valor}`;
};

/** Texto no lugar do botão de categoria: o que não é gasto não tem categoria para trocar. */
export const notaDoTipo = (l) => {
  if (ehReceita(l)) return 'Receita';
  return ehTransferencia(l) ? `${rotuloTipo(l)}, não conta` : '';
};
