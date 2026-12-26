// Util: pluggyMapper
// Responsabilidade: camada anticorrupção da Pluggy, pura. O formato dela morre aqui; para dentro
//   só circulam contas e lançamentos do domínio. Titular, documentos e contas de terceiros são
//   lidos em memória e descartados nesta fronteira.
// Depende de: crypto, utils/lancamentos, utils/categorizador

'use strict';

const crypto = require('crypto');
const { diaCivil, somarMeses } = require('./lancamentos');
const { normalizarDescricao } = require('./categorizador');
const { sanitizarValor } = require('./validators');

/** Código de compensação → nome. Fora da lista, usa o nome da conta. */
const BANCOS = {
    '001': 'Banco do Brasil', '033': 'Santander', '077': 'Inter', '102': 'XP', '104': 'Caixa',
    '208': 'BTG Pactual', '212': 'Banco Original', '237': 'Bradesco', '260': 'Nubank',
    '290': 'PagBank', '323': 'Mercado Pago', '336': 'C6 Bank', '341': 'Itaú', '348': 'XP',
    '380': 'PicPay', '422': 'Safra', '735': 'Neon', '748': 'Sicredi', '756': 'Sicoob',
};

const texto = (valor) => (valor == null ? '' : String(valor).trim());
const digitos = (valor) => texto(valor).replace(/\D/g, '');

const tipoDaConta = ({ type, subtype }) => {
    if (type === 'CREDIT' || subtype === 'CREDIT_CARD') return 'cartao';
    return /SAVINGS/.test(texto(subtype)) ? 'poupanca' : 'corrente';
};

/**
 * Banco pelo código em `bankData.transferNumber` ("208/0001/..."). `connector.name` não serve:
 * vem "MeuPluggy" para qualquer banco.
 * @returns {string|null}
 */
const bancoPeloCodigo = (conta) => {
    const casa = /^\s*(\d{1,4})\s*\//.exec(texto(conta?.bankData?.transferNumber));
    return casa ? BANCOS[casa[1].padStart(3, '0')] || null : null;
};

/**
 * HMAC do número completo da conta, para a RP-17 distinguir contas com os mesmos 4 finais sem
 * guardar o número. Sem segredo no servidor, devolve null e o casamento usa os finais.
 */
const chaveDoNumero = (numero, segredo) => {
    if (!segredo || !digitos(numero)) return null;
    return crypto.createHmac('sha256', segredo).update(`pluggy-conta:${digitos(numero)}`).digest('hex');
};

/**
 * Contas de um item → contas do domínio. Recebe a lista inteira porque o cartão vem com
 * `bankData` null e herda o banco das contas da mesma conexão.
 *
 * @param {Array<object>} contas - `results` de GET /accounts
 * @param {{ segredo?: string }} [opcoes]
 * @returns {Array<object>}
 */
const mapearContas = (contas, { segredo } = {}) => {
    const bancos = [...new Set(contas.map(bancoPeloCodigo).filter(Boolean))];
    // Com mais de um banco no mesmo item não dá para saber de qual é o cartão.
    const herdado = bancos.length === 1 ? bancos[0] : null;

    return contas.filter((conta) => conta?.id).map((conta) => {
        const tipo = tipoDaConta(conta);
        const nome = texto(conta.marketingName) || texto(conta.name) || 'Conta';
        const vencimento = tipo === 'cartao' ? diaCivil(conta.creditData?.balanceDueDate) : null;
        const limite = tipo === 'cartao' ? Number(conta.creditData?.creditLimit ?? NaN) : NaN;
        return {
            idExterno: String(conta.id),
            banco: bancoPeloCodigo(conta) || herdado || nome,
            nome,
            numeroFinal: digitos(conta.number).slice(-4) || null,
            chaveNumero: chaveDoNumero(conta.number, segredo),
            tipo,
            saldo: sanitizarValor(conta.balance),
            limite: Number.isFinite(limite) ? sanitizarValor(limite) : null,
            diaVencimento: vencimento ? Number(vencimento.slice(8, 10)) : null,
        };
    });
};

/** Nome da conexão: os bancos das suas contas, sem repetir. */
const nomeDaConexao = (contas) => [...new Set(contas.map((c) => c.banco).filter(Boolean))].join(' + ') || 'Banco';

const documentoDe = (pessoa) => {
    const doc = pessoa?.documentNumber;
    const limpo = digitos(doc && typeof doc === 'object' ? doc.value : doc);
    return limpo.length === 11 || limpo.length === 14 ? limpo : null;
};

/** Pagador e recebedor com o mesmo documento. Só o booleano sai daqui. */
const ehMesmoTitular = (paymentData) => {
    const pagador = documentoDe(paymentData?.payer);
    return Boolean(pagador) && pagador === documentoDe(paymentData?.receiver);
};

/** CPFs dos titulares das contas de alguém, só para comparar em memória. Nunca gravar nem logar. */
const documentosDosTitulares = (contas) => new Set(
    (contas || []).map((conta) => digitos(conta?.taxNumber)).filter((doc) => doc.length === 11),
);

/**
 * EC-8: quem está do outro lado do lançamento é a outra pessoa do espaço? Só o booleano sai daqui.
 * @param {object} transacao
 * @param {'entrada'|'saida'} direcao
 * @param {Set<string>} documentos - da outra pessoa
 * @returns {boolean|null} null quando o banco não informou o documento
 */
const contraparteEhMembro = (transacao, direcao, documentos) => {
    const { payer, receiver } = transacao?.paymentData || {};
    const doc = documentoDe(direcao === 'saida' ? receiver : payer);
    return doc ? documentos.has(doc) : null;
};

/** RP-2: `type` manda. Sem ele, o sinal decide, e no cartão o sinal é invertido. */
const direcaoDe = ({ type, amount }, tipoConta) => {
    if (type === 'DEBIT') return 'saida';
    if (type === 'CREDIT') return 'entrada';
    const positivo = Number(amount) > 0;
    return (tipoConta === 'cartao' ? !positivo : positivo) ? 'entrada' : 'saida';
};

/**
 * RP-3: a parcela n conta no mês da compra mais n − 1. Sem data da compra ou número, vale `date`.
 * @returns {{ dia: string|null, parcela: object|null }}
 */
const situarParcela = (transacao) => {
    const meta = transacao.creditCardMetadata || {};
    const numero = Number(meta.installmentNumber);
    const total = Number(meta.totalInstallments);
    const compra = diaCivil(meta.purchaseDate);
    const temNumero = Number.isInteger(numero) && numero >= 1;

    return {
        dia: compra && temNumero ? somarMeses(compra, numero - 1) : diaCivil(transacao.date),
        parcela: temNumero && Number.isInteger(total) && total > 1
            ? { numero, total, dataCompra: compra ? new Date(`${compra}T00:00:00.000Z`) : null }
            : null,
    };
};

/** Mês de vencimento da fatura em que o banco prevê a compra ("YYYY-MM"), ou null. */
const mesDaFatura = (meta) => /^\d{4}-\d{2}/.exec(texto(meta?.billForecastDate))?.[0] ?? null;

/**
 * Transação da Pluggy → fatos do lançamento, ainda sem tipo e categoria (utils/classificacao).
 * @param {object} transacao
 * @param {'corrente'|'poupanca'|'cartao'} tipoConta
 * @returns {object|null} null quando não há id, data ou valor aproveitável
 */
const mapearTransacao = (transacao, tipoConta) => {
    if (!transacao?.id) return null;
    // `== null` à parte: Number(null) é 0 e apagaria o valor da compra nacional.
    const naMoedaDaConta = transacao.amountInAccountCurrency;
    const valor = sanitizarValor(Math.abs(Number(naMoedaDaConta == null ? transacao.amount : naMoedaDaConta)));
    const { dia, parcela } = situarParcela(transacao);
    if (!dia || valor <= 0) return null;

    const descricaoBanco = texto(transacao.descriptionRaw) || texto(transacao.description);
    return {
        idExterno: String(transacao.id),
        idProvedor: texto(transacao.providerId) || null,
        descricao: (texto(transacao.description) || descricaoBanco || 'Sem descrição').slice(0, 200),
        parcela,
        situacao: transacao.status === 'PENDING' ? 'pendente' : 'confirmada',
        bruto: {
            dia,
            valor,
            direcao: direcaoDe(transacao, tipoConta),
            descricao: descricaoBanco.slice(0, 300),
            categoriaId: texto(transacao.categoryId) || null,
            operacao: texto(transacao.operationType) || null,
            mesmoTitular: ehMesmoTitular(transacao.paymentData),
            fatura: mesDaFatura(transacao.creditCardMetadata),
        },
    };
};

/**
 * RP-17: identidade de um lançamento quando o ID mudou. Não é única: duas compras iguais no
 * mesmo dia têm a mesma assinatura, por isso quem casa precisa contar repetições.
 */
const assinaturaDoLancamento = ({ bruto, parcela }) => [
    bruto.dia,
    bruto.direcao,
    Math.round(bruto.valor * 100),
    normalizarDescricao(bruto.descricao),
    parcela ? `${parcela.numero}/${parcela.total}` : '',
].join('|');

module.exports = {
    mapearContas,
    nomeDaConexao,
    mapearTransacao,
    documentosDosTitulares,
    contraparteEhMembro,
    assinaturaDoLancamento,
    chaveDoNumero,
};
