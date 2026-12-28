// Util: faturas
// Responsabilidade: o que falta pagar da fatura atual do cartão e as parcelas que ainda vão entrar (RP-18).
// Depende de: utils/categoriasPluggy, utils/classificacao, utils/validators

'use strict';

const { ehPagamentoDeCartao } = require('./categoriasPluggy');
const { ehPagamentoDeFatura } = require('./classificacao');
const { sanitizarValor } = require('./validators');

/** Pagamento até tantos dias depois do vencimento anterior ainda pode ser o dele, feito com atraso. */
const DIAS_DE_ATRASO = 10;
/** Diferença que não conta como falta: a previsão de fatura do banco nem sempre bate no centavo. */
const FOLGA = 0.02;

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

/** Um mês antes, no mesmo dia de vencimento. */
const vencimentoAnterior = (diaVencimento, vencimento) => {
    const [ano, mes] = vencimento.split('-').map(Number);
    return proximoVencimento(diaVencimento, mes === 1 ? `${ano - 1}-12-01` : `${ano}-${doisDigitos(mes - 1)}-01`);
};
const diasDepois = (dia, base) => (Date.parse(dia) - Date.parse(base)) / 86400000;

/**
 * Quanto já foi pago da fatura atual: o que entrou no cartão depois do vencimento anterior. Quem atrasou a
 * anterior paga primeiro a anterior.
 * @param {object[]} pagamentos - `bruto` de cada um
 * @param {number|null} totalAnterior - null quando não se conhece a fatura anterior
 */
const pagoDaAtual = (pagamentos, totalAnterior, anterior, antesDela) => {
    let falta = totalAnterior === null
        ? Infinity
        : totalAnterior - pagamentos.filter((p) => p.dia > antesDela && p.dia <= anterior).reduce((soma, p) => soma + p.valor, 0);
    const folga = (totalAnterior || 0) * FOLGA;
    return pagamentos.filter((p) => p.dia > anterior).sort((a, b) => a.dia.localeCompare(b.dia)).reduce((soma, p) => {
        if (falta > folga && diasDepois(p.dia, anterior) <= DIAS_DE_ATRASO) { falta -= p.valor; return soma; }
        return soma + p.valor;
    }, 0);
};

/**
 * Soma compras e desconta estornos pelo mês de fatura que o banco informa, e abate o que já foi pago. O
 * pagamento da fatura anterior fica de fora. Usa os fatos do banco (`bruto`), então editar um lançamento
 * no app não muda a fatura.
 *
 * @param {{ diaVencimento: number|null }} conta
 * @param {Array<{ bruto: object }>} lancamentos - do cartão
 * @param {string} hoje - "YYYY-MM-DD"
 * @returns {{ vencimento: string, valor: number, total: number, pago: number, futuras: number }|null}
 *   `valor` é o que falta pagar. null sem dados do banco
 */
const calcularFatura = (conta, lancamentos, hoje) => {
    const ehPagamento = ({ bruto }) => ehPagamentoDeCartao(bruto.categoriaId) || ehPagamentoDeFatura(bruto);
    const doBanco = lancamentos.filter((l) => l.bruto?.fatura && !ehPagamento(l));
    if (!conta.diaVencimento || !doBanco.length) return null;

    const vencimento = proximoVencimento(conta.diaVencimento, hoje);
    const mes = vencimento.slice(0, 7);
    const somar = (lista) => sanitizarValor(lista.reduce(
        (soma, { bruto }) => soma + (bruto.direcao === 'saida' ? bruto.valor : -bruto.valor), 0,
    ));
    const total = somar(doBanco.filter((l) => l.bruto.fatura === mes));

    const anterior = vencimentoAnterior(conta.diaVencimento, vencimento);
    const daAnterior = doBanco.filter((l) => l.bruto.fatura === anterior.slice(0, 7));
    const pago = sanitizarValor(pagoDaAtual(
        lancamentos.filter((l) => l.bruto?.direcao === 'entrada' && ehPagamento(l)).map((l) => l.bruto),
        daAnterior.length ? somar(daAnterior) : null, anterior, vencimentoAnterior(conta.diaVencimento, anterior),
    ));
    return {
        vencimento,
        valor: pago ? sanitizarValor(Math.max(0, total - pago)) : total,
        total,
        pago,
        futuras: somar(doBanco.filter((l) => l.bruto.fatura > mes)),
    };
};

module.exports = { proximoVencimento, calcularFatura };
