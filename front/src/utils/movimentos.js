// Util: movimentos
// Responsabilidade: regra única de como cada transação conta no mês (RP-9). Receita e
//   despesa mudam o resultado; transferência só troca o dinheiro de lugar. Nenhuma tela
//   deve deduzir "se não é receita, é despesa": é assim que uma transferência vira gasto.
// Depende de: nada (funções puras)

export const TIPO_RECEITA = 'receita';
export const TIPO_DESPESA = 'despesa';
export const TIPO_TRANSFERENCIA = 'transferencia';

/** Categoria padrão de uma transferência entre contas ou pagamento de fatura. */
export const CATEGORIA_TRANSFERENCIA = 'Transferência';

const CATEGORIA_INVESTIMENTO = 'Investimentos';

/** Arredonda para 2 casas antes de qualquer exibição/soma monetária. */
const roundTo = (valor) => Math.round((Number(valor) || 0) * 100) / 100;

export const ehReceita = (transacao) => transacao?.tipo === TIPO_RECEITA;
export const ehDespesa = (transacao) => transacao?.tipo === TIPO_DESPESA;
export const ehTransferencia = (transacao) => transacao?.tipo === TIPO_TRANSFERENCIA;

/**
 * Sentido do dinheiro. Dados antigos não têm `direcao`, então ela sai do tipo.
 *
 * @param {{ tipo?: string, direcao?: string }} transacao
 * @returns {'entrada'|'saida'|null} null quando não dá para saber (nunca chuta)
 */
export function direcaoDe(transacao) {
  const direcao = transacao?.direcao;
  if (direcao === 'entrada' || direcao === 'saida') return direcao;
  if (ehReceita(transacao)) return 'entrada';
  if (ehDespesa(transacao)) return 'saida';
  return null;
}

/**
 * Totais do mês. Não há saldo encadeado: o resultado é só o que entrou menos o que saiu
 * naquele mês, sem transferências.
 *
 * @param {Array<{ tipo?: string, valor?: number }>} transacoes
 * @returns {{ receitas: number, despesas: number, resultado: number }}
 */
export function calcularTotais(transacoes) {
  const lista = Array.isArray(transacoes) ? transacoes : [];
  const somar = (filtro) => roundTo(
    lista.filter(filtro).reduce((total, t) => total + (Number(t.valor) || 0), 0),
  );
  const receitas = somar(ehReceita);
  const despesas = somar(ehDespesa);
  return { receitas, despesas, resultado: roundTo(receitas - despesas) };
}

/**
 * Nome do tipo para leitura humana (lista e exportações).
 *
 * @param {{ tipo?: string, direcao?: string, categoria?: string }} transacao
 * @returns {string}
 */
export function rotuloTipo(transacao) {
  if (ehReceita(transacao)) return 'Receita';
  if (ehDespesa(transacao)) return 'Despesa';
  if (!ehTransferencia(transacao)) return '';

  const direcao = direcaoDe(transacao);
  if (transacao.categoria === CATEGORIA_INVESTIMENTO && direcao) {
    return direcao === 'saida' ? 'Aporte' : 'Resgate';
  }
  if (direcao === 'saida') return 'Transferência enviada';
  if (direcao === 'entrada') return 'Transferência recebida';
  return 'Transferência';
}
