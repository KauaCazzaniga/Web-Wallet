// Util: dinheiro
// Responsabilidade: ler e escrever valores do jeito brasileiro nos formulários: "7.000" é sete mil, e não
//   sete. O campo numérico do navegador lia o ponto como vírgula.
// Depende de: nada (funções puras)

const MILHAR = /^\d{1,3}(\.\d{3})+$/;
const DECIMAL = /^\d+([.,]\d{1,2})?$/;

/**
 * Texto digitado → número. Com vírgula, ela separa os centavos e os pontos são de milhar. Sem vírgula, ponto
 * seguido de três algarismos é de milhar; seguido de um ou dois, são centavos ("37.5").
 * @param {string|number|null|undefined} texto
 * @returns {number|null} null quando vazio ou quando não dá para saber o que a pessoa quis dizer
 */
export const lerReais = (texto) => {
  if (typeof texto === 'number') return Number.isFinite(texto) ? texto : null;
  const limpo = String(texto ?? '').replace(/R\$|\s/gi, '').replace(/,$/, '');
  if (!limpo) return null;
  const [inteiro, ...resto] = limpo.split(',');
  if (resto.length > 1) return null;
  if (MILHAR.test(inteiro)) {
    return resto.length && !/^\d{1,2}$/.test(resto[0]) ? null : Number(`${inteiro.replaceAll('.', '')}.${resto[0] || 0}`);
  }
  return DECIMAL.test(limpo) ? Number(limpo.replace(',', '.')) : null;
};

/** Número → o que aparece no campo: "7.000,00". Sem valor, vazio. */
export const paraCampo = (valor) => {
  const numero = lerReais(valor);
  return numero === null ? '' : numero.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

/** Mensagem para um valor obrigatório, ou undefined se está certo. */
export const erroDeValor = (texto) => {
  const valor = lerReais(texto);
  if (valor === null && String(texto ?? '').trim()) return 'Escreva o valor assim: 1.234,56.';
  return valor >= 0.01 ? undefined : 'Digite um valor maior que zero.';
};
