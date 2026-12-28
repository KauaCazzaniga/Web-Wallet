// Teste: banco-falso
// Responsabilidade: fazer o papel da Pluggy. Mesmas rotas e formatos, com contas e compras inventadas e
//   contadas a partir de hoje, para a API do Waltrix passar pelo código de verdade.
// Depende de: ./ambiente
//
// Cada compra tem ID fixo, feito da conta, do mês e da linha: ler duas vezes dá o mesmo resultado, como
// no banco real. O que os cenários do painel acrescentam entra por `extras`.

'use strict';

const { ANA, BETO, ITENS } = require('./ambiente.cjs');

const MESES = 6;
const DIA_MS = 86400000;

const doisDigitos = (n) => String(n).padStart(2, '0');
const ultimoDia = (ano, mes) => new Date(Date.UTC(ano, mes, 0)).getUTCDate();
const diaEm = (mesIso, dia) => {
    const [ano, mes] = mesIso.split('-').map(Number);
    return `${mesIso}-${doisDigitos(Math.min(dia, ultimoDia(ano, mes)))}`;
};
const somarMeses = (mesIso, n) => {
    const [ano, mes] = mesIso.split('-').map(Number);
    return new Date(Date.UTC(ano, mes - 1 + n, 1)).toISOString().slice(0, 7);
};
const somarDias = (dia, n) => new Date(Date.parse(dia) + n * DIA_MS).toISOString().slice(0, 10);
const hojeCivil = (agora = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora);

/** Nomes de banco reais só porque o app os lê pelo código; donos, valores e números são inventados. */
const CONTAS = [
    { id: 'conta-ana-itau', item: ITENS.anaPrincipal, dono: ANA, banco: '341', nome: 'Conta Corrente', numero: '11111-1', saldo: 4280.35 },
    { id: 'cartao-ana-itau', item: ITENS.anaPrincipal, dono: ANA, cartao: true, nome: 'Cartão Platinum', numero: '4001', limite: 9000, vence: 10 },
    { id: 'conta-ana-digital', item: ITENS.anaDigital, dono: ANA, banco: '260', nome: 'Conta Digital', numero: '22222-2', saldo: 1935.8 },
    { id: 'conta-beto-santander', item: ITENS.beto, dono: BETO, banco: '033', nome: 'Conta Corrente', numero: '33333-3', saldo: 2710.12 },
    { id: 'cartao-beto-santander', item: ITENS.beto, dono: BETO, cartao: true, nome: 'Cartão Gold', numero: '4002', limite: 6000, vence: 20 },
    { id: 'conta-beto-inter', item: ITENS.betoNovo, dono: BETO, banco: '077', nome: 'Conta Digital', numero: '55555-5', saldo: 640 },
];

/**
 * O que se repete todo mês. `valor` é o de base; `varia` diz quanto ele balança de um mês para o outro.
 * `de`/`para` são os CPFs inventados de quem paga e de quem recebe.
 */
const TODO_MES = [
    { conta: 'conta-ana-itau', dia: 5, texto: 'SALARIO EMPRESA EXEMPLO', valor: 6200, categoria: '01010000', entra: true },
    { conta: 'conta-beto-santander', dia: 5, texto: 'SALARIO LOJA EXEMPLO', valor: 4800, categoria: '01010000', entra: true },

    { conta: 'conta-ana-itau', dia: 6, texto: 'Pix enviado Imobiliaria Exemplo Aluguel', valor: 1850, categoria: '05000000' },
    { conta: 'conta-ana-itau', dia: 12, texto: 'DEBITO AUT ENEL ENERGIA', valor: 214.9, varia: 60, categoria: '05000000' },
    { conta: 'conta-ana-itau', dia: 15, texto: 'VIVO FIBRA', valor: 119.9, categoria: '07010000' },
    { conta: 'conta-ana-itau', dia: 8, texto: 'PAGAMENTO FATURA CARTAO LOJAS BELA', valor: 320.45, varia: 80, categoria: '05000000' },
    { conta: 'conta-ana-itau', dia: 7, texto: 'Pix enviado Ana Teste', valor: 500, categoria: '04000000', de: ANA, para: ANA, operacao: 'PIX' },
    { conta: 'conta-ana-digital', dia: 7, texto: 'Pix recebido Ana Teste', valor: 500, categoria: '04000000', entra: true, de: ANA, para: ANA, operacao: 'PIX' },
    { conta: 'conta-ana-digital', dia: 9, texto: 'Pix enviado Beto Teste', valor: 300, categoria: '05000000', de: ANA, para: BETO, operacao: 'PIX' },
    { conta: 'conta-beto-santander', dia: 9, texto: 'Pix recebido Ana Teste', valor: 300, categoria: '05000000', entra: true, de: ANA, para: BETO, operacao: 'PIX' },
    { conta: 'conta-ana-digital', dia: 18, texto: 'FARMACIA EXEMPLO', valor: 74.3, varia: 40, categoria: '18000000' },
    { conta: 'conta-beto-santander', dia: 11, texto: 'POSTO EXEMPLO', valor: 210, varia: 50, categoria: '19000000' },
    { conta: 'conta-beto-santander', dia: 22, texto: 'Pix enviado Academia Exemplo', valor: 109.9, categoria: '07030000' },

    { conta: 'cartao-ana-itau', dia: 3, texto: 'SUPERMERCADO EXEMPLO', valor: 412.6, varia: 120, categoria: '10000000' },
    { conta: 'cartao-ana-itau', dia: 14, texto: 'NETFLIX.COM', valor: 44.9, categoria: '09000000' },
    { conta: 'cartao-ana-itau', dia: 17, texto: 'MAXI MERCADO', valor: 188.2, varia: 70, categoria: '10000000' },
    { conta: 'cartao-ana-itau', dia: 21, texto: 'RESTAURANTE DO BAIRRO', valor: 96.5, varia: 45, categoria: '11000000' },
    { conta: 'cartao-beto-santander', dia: 4, texto: 'IFOOD RESTAURANTE', valor: 68.9, varia: 35, categoria: '11000000' },
    { conta: 'cartao-beto-santander', dia: 13, texto: 'SPOTIFY', valor: 31.9, categoria: '09000000' },
    { conta: 'cartao-beto-santander', dia: 19, texto: 'PET SHOP EXEMPLO', valor: 135, varia: 60, categoria: '08030000' },
    { conta: 'cartao-beto-santander', dia: 25, texto: 'CINEMA EXEMPLO', valor: 78, varia: 30, categoria: '21000000' },
];

/** Compra parcelada da Ana, feita há três meses: aparece em cada mês e nos próximos. */
const PARCELADA = { conta: 'cartao-ana-itau', texto: 'LOJA DE MOVEIS EXEMPLO', valor: 189.9, total: 8, ha: 3, dia: 16, categoria: '17030000' };

/** Balanço que parece real e é sempre igual para o mesmo mês e a mesma linha. */
const balanco = (mesIso, linha, varia = 0) => {
    const [ano, mes] = mesIso.split('-').map(Number);
    return Math.round((((ano * 12 + mes) * 7 + linha * 13) % 11 / 10 * 2 - 1) * varia * 100) / 100;
};

/** Mês da fatura em que a compra cai: fecha sete dias antes do vencimento. */
const mesDaFatura = (dia, vence) => {
    const mes = dia.slice(0, 7);
    const fecha = somarDias(diaEm(mes, vence), -7);
    return dia < fecha ? mes : somarMeses(mes, 1);
};

const pessoa = (p) => (p ? { documentNumber: { type: 'CPF', value: p.cpf } } : null);

/** Compra no formato da Pluggy. */
const transacao = ({ id, conta, dia, texto, valor, categoria, entra, de, para, operacao, meta, status }) => {
    const { cartao, vence } = CONTAS.find((c) => c.id === conta);
    return {
        id,
        accountId: conta,
        description: texto,
        descriptionRaw: texto,
        // No cartão, compra é positiva; na conta, saída é negativa.
        amount: (cartao ? !entra : entra) ? valor : -valor,
        type: entra ? 'CREDIT' : 'DEBIT',
        date: `${dia}T12:00:00.000Z`,
        status: status || 'POSTED',
        categoryId: categoria || null,
        operationType: operacao || null,
        paymentData: de || para ? { payer: pessoa(de), receiver: pessoa(para) } : null,
        creditCardMetadata: cartao ? { billForecastDate: `${mesDaFatura(dia, vence)}-01`, ...meta } : null,
    };
};

const faturaDoMes = (compras, conta, mesIso) => Math.round(compras
    .filter((t) => t.accountId === conta && t.creditCardMetadata.billForecastDate.startsWith(mesIso) && t.categoryId !== '05100000')
    .reduce((soma, t) => soma + (t.type === 'DEBIT' ? 1 : -1) * Math.abs(t.amount), 0) * 100) / 100;

const parcelas = (hoje) => {
    const mesDaCompra = somarMeses(hoje.slice(0, 7), -PARCELADA.ha);
    const compra = diaEm(mesDaCompra, PARCELADA.dia);
    return Array.from({ length: PARCELADA.total }, (_, i) => {
        const dia = diaEm(somarMeses(mesDaCompra, i), PARCELADA.dia);
        return transacao({
            ...PARCELADA, id: `parcelada-${i + 1}`, dia, status: dia > hoje ? 'PENDING' : 'POSTED',
            texto: `${PARCELADA.texto} ${doisDigitos(i + 1)}/${doisDigitos(PARCELADA.total)}`,
            meta: { purchaseDate: `${compra}T12:00:00.000Z`, installmentNumber: i + 1, totalInstallments: PARCELADA.total },
        });
    });
};

/** Pagamento das faturas que já venceram: sai da conta e entra no cartão, na mesma data. */
const pagamentosDeFatura = (compras, hoje) => {
    const lista = [];
    for (const [cartao, conta] of [['cartao-ana-itau', 'conta-ana-itau'], ['cartao-beto-santander', 'conta-beto-santander']]) {
        const { vence } = CONTAS.find((c) => c.id === cartao);
        for (let i = -MESES + 1; i <= 0; i += 1) {
            const mes = somarMeses(hoje.slice(0, 7), i);
            const dia = diaEm(mes, vence);
            const valor = faturaDoMes(compras, cartao, mes);
            if (dia > hoje || valor <= 0) continue;
            lista.push(
                transacao({ id: `fatura-saida-${cartao}-${mes}`, conta, dia, texto: 'PAGAMENTO FATURA CARTAO', valor, categoria: '05100000' }),
                transacao({ id: `fatura-entrada-${cartao}-${mes}`, conta: cartao, dia, texto: 'PAGAMENTO RECEBIDO', valor, categoria: '05100000', entra: true }),
            );
        }
    }
    return lista;
};

/**
 * Tudo o que os bancos sabem hoje.
 * @param {string} hoje "YYYY-MM-DD"
 * @param {Array<object>} [extras] - movimentos criados pelos cenários do painel, no formato de `transacao`
 */
const movimentos = (hoje, extras = []) => {
    const compras = parcelas(hoje);
    for (let i = -MESES; i <= 0; i += 1) {
        const mes = somarMeses(hoje.slice(0, 7), i);
        TODO_MES.forEach((linha, n) => {
            const dia = diaEm(mes, linha.dia);
            if (dia > hoje) return;
            const valor = Math.round((linha.valor + balanco(mes, n, linha.varia)) * 100) / 100;
            compras.push(transacao({ ...linha, id: `mes-${linha.conta}-${mes}-${n}`, dia, valor }));
        });
    }
    const todas = [...compras, ...pagamentosDeFatura(compras.filter((t) => t.creditCardMetadata), hoje), ...extras.map(transacao)];
    return todas.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
};

const proximoVencimento = (vence, hoje) => {
    const deste = diaEm(hoje.slice(0, 7), vence);
    return deste >= hoje ? deste : diaEm(somarMeses(hoje.slice(0, 7), 1), vence);
};

const contasDoItem = (itemId, hoje, todas) => CONTAS.filter((c) => c.item === itemId).map((c) => {
    const base = { id: c.id, itemId, name: c.nome, marketingName: c.nome, number: c.numero, owner: c.dono.name, taxNumber: c.dono.cpf };
    if (!c.cartao) {
        return { ...base, type: 'BANK', subtype: 'CHECKING_ACCOUNT', balance: c.saldo, bankData: { transferNumber: `${c.banco}/0001/${c.numero}` } };
    }
    const usado = todas.filter((t) => t.accountId === c.id).reduce((soma, t) => soma + (t.type === 'DEBIT' ? 1 : -1) * Math.abs(t.amount), 0);
    return {
        ...base, type: 'CREDIT', subtype: 'CREDIT_CARD', balance: Math.max(0, Math.round(usado * 100) / 100), bankData: null,
        creditData: { creditLimit: c.limite, balanceDueDate: `${proximoVencimento(c.vence, hoje)}T12:00:00.000Z` },
    };
});

const recusar = (status, codigo) => Promise.reject(Object.assign(new Error(`Pluggy de teste: ${status}`), {
    response: { status, data: { codeDescription: codigo } },
}));

/**
 * O `axios` que a API de teste recebe no lugar do verdadeiro. Cada credencial só enxerga os próprios
 * itens, como na Pluggy.
 * @param {() => Promise<{ extras: Array<object>, atraso: Record<string, number>, foraDoAr: boolean }>} lerEstado
 */
const criarPluggyFalsa = (lerEstado, agora = () => new Date()) => ({
    async request({ method, url, data, headers }) {
        const { pathname, searchParams } = new URL(url);
        const estado = await lerEstado();
        if (estado.foraDoAr) return recusar(503);
        if (pathname === '/auth') {
            const dono = [ANA, BETO].find((p) => p.clientId === data.clientId && p.clientSecret === data.clientSecret);
            return dono ? { data: { apiKey: `chave-${dono.chave}` } } : recusar(401);
        }

        const dono = [ANA, BETO].find((p) => headers?.['X-API-KEY'] === `chave-${p.chave}`);
        if (!dono) return recusar(403);
        const doDono = (itemId) => CONTAS.some((c) => c.item === itemId && c.dono === dono);
        const hoje = hojeCivil(agora());

        const item = /^\/items\/([^/]+)$/.exec(pathname)?.[1];
        if (item) {
            if (!doDono(item)) return recusar(404);
            // O Meu Pluggy não deixa o app pedir coleta: o teste recusa igual.
            if (method === 'PATCH') return recusar(400, 'MEU_PLUGGY_ITEM_UPDATE_NOT_ALLOWED');
            const lidoEm = agora().getTime() - (estado.atraso[item] || 0) * DIA_MS;
            return { data: { id: item, status: 'UPDATED', executionStatus: 'SUCCESS', lastUpdatedAt: new Date(lidoEm).toISOString() } };
        }

        const todas = movimentos(hoje, estado.extras);
        if (pathname === '/accounts') {
            const itemId = searchParams.get('itemId');
            return doDono(itemId) ? { data: { results: contasDoItem(itemId, hoje, todas) } } : recusar(404);
        }
        if (pathname === '/v2/transactions') {
            const conta = CONTAS.find((c) => c.id === searchParams.get('accountId') && c.dono === dono);
            if (!conta) return recusar(404);
            const corte = somarDias(hoje, -(estado.atraso[conta.item] || 0));
            const desde = searchParams.get('dateFrom');
            const results = todas.filter((t) => t.accountId === conta.id && t.date.slice(0, 10) >= desde
                && (t.status === 'PENDING' || t.date.slice(0, 10) <= corte));
            return { data: { results, next: null } };
        }
        return recusar(404);
    },
});

module.exports = { CONTAS, movimentos, contasDoItem, criarPluggyFalsa, faturaDoMes, mesDaFatura, proximoVencimento, hojeCivil, somarDias, somarMeses, diaEm };
