// Util: faturas
// Responsabilidade: valor da fatura atual do cartão e das parcelas que ainda vão entrar (RP-18).
// Depende de: utils/categoriasPluggy, utils/validators

'use strict';

const { ehPagamentoDeCartao } = require('./categoriasPluggy');
const { sanitizarValor } = require('./validators');

const doisDigitos = (n) => String(n).padStart(2, '0');

/**
 * Próximo vencimento a partir de hoje, inclusive. A fatura fechada continua sendo a atual até
 * vencer: é ela que a pessoa ainda precisa pagar.
 * @param {number} diaVencimento
 * @param {string} hoje - "YYYY-MM-DD"
 * @returns {string} "YYYY-MM-DD"
 */
const proximoVencimento = (diaVencimento, hoje) => {
    const noMes = (ano, mes) => {
        const ultimoDia = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
        return `${ano}-${doisDigitos(mes)}-${doisDigitos(Math.min(diaVencimento, ultimoDia))}`;
    };
    const [ano, mes] = hoje.split('-').map(Number);
    const deste = noMes(ano, mes);
    if (hoje <= deste) return deste;
    return mes === 12 ? noMes(ano + 1, 1) : noMes(ano, mes + 1);
};

/**
 * Soma compras e desconta estornos pelo mês de fatura que o banco informa. O pagamento da fatura
 * anterior aparece dentro da atual e fica de fora. Usa os fatos do banco (`bruto`), então editar
 * um lançamento no app não muda a fatura.
 *
 * @param {{ diaVencimento: number|null }} conta
 * @param {Array<{ bruto: object }>} lancamentos - do cartão
 * @param {string} hoje - "YYYY-MM-DD"
 * @returns {{ vencimento: string, valor: number, futuras: number }|null} null sem dados do banco
 */
const calcularFatura = (conta, lancamentos, hoje) => {
    const doBanco = lancamentos.filter((l) => l.bruto?.fatura && !ehPagamentoDeCartao(l.bruto.categoriaId));
    if (!conta.diaVencimento || !doBanco.length) return null;

    const vencimento = proximoVencimento(conta.diaVencimento, hoje);
    const mes = vencimento.slice(0, 7);
    const somar = (lista) => sanitizarValor(lista.reduce(
        (soma, { bruto }) => soma + (bruto.direcao === 'saida' ? bruto.valor : -bruto.valor), 0,
    ));
    return {
        vencimento,
        valor: somar(doBanco.filter((l) => l.bruto.fatura === mes)),
        futuras: somar(doBanco.filter((l) => l.bruto.fatura > mes)),
    };
};

module.exports = { proximoVencimento, calcularFatura };
