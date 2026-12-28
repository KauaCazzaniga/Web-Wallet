// Util: classificacao
// Responsabilidade: decidir tipo e categoria dos lançamentos da Pluggy (RP-4 a RP-6, RP-19 e RP-20).
//   Função pura sobre os fatos do banco (`bruto`), então rodar de novo dá o mesmo resultado, em
//   qualquer ordem de sincronização das conexões.
// Depende de: utils/lancamentos, utils/categoriasPluggy, utils/categorizador

'use strict';

const { ehCategoriaDeTransferencia, tipoDoBanco, CATEGORIA_INVESTIMENTOS, CATEGORIA_TRANSFERENCIA } = require('./lancamentos');
const { normalizarDescricao, sugerirCategoria } = require('./categorizador');
const cat = require('./categoriasPluggy');

const DIAS_FATURA = 5;
/** Faturas se repetem a cada mês: a esta distância, o pagamento recebido ainda é do mesmo ciclo. */
const DIAS_CICLO = 20;
const DIAS_ENTRE_CONTAS = 2;
const DIAS_REEMBOLSO = 90;
/** O estorno de débito não diz a loja; mais longe que isso, valor igual é coincidência. */
const DIAS_ESTORNO_SEM_NOME = 10;
/** Menos que isso não identifica ninguém. */
const MIN_CONTRAPARTE = 5;

const RE_PAGAMENTO = /\b(pagamentos?|pagto|pgto)\b|\bpag\.? (de |da )?(fatura|cartao)|\bfatura\b/;
const RE_ESTORNO = /\b(estorno|reembolso|devolucao|cancelamento|cashback|credito de compra)\b/;
const RE_FATURA = /\bfatura\b|\b(pagamento|pagto|pgto|pag|deb(ito)?\.? aut(omatico)?)\b.*\bcartao\b/;
/** Diz fatura e cartão: vale mais que a categoria, que o Mercado Pago manda como "Serviços". */
const RE_FATURA_DE_CARTAO = /\bfatura\b.*\bcartao\b|\bcartao\b.*\bfatura\b/;
const RE_REEMBOLSO = /\b(estorno|reembolso|devolucao|devolvid[oa])\b/;
const RE_PALAVRAS_DE_OPERACAO = /\b(estorno|reembolso|devolucao|devolvid[oa]|enviad[oa]|recebid[oa]|pagamento|transferencia|lancamento|pix|ted|doc|de|do|da|com|para|visa|electron)\b/g;
const RE_COMPRA_DEBITO = /\bcartao de debito\b|\bcompra\b/;
const RE_TRANSFERENCIA = /\b(pix|ted|doc|tef|transferencia|transf)\b/;
const RE_APLICACAO = /\b(aplicacao|aplic|resgate|cdb|rdb|lci|lca|tesouro direto|caixinha|cofrinho)\b/;
const RE_NAO_APLICACAO = /\b(rendimentos?|juros|pontos|milhas|cashback)\b/;
const RE_PAGAMENTO_GENERICO = /\b(pix|boleto|pagamento|pagto|pgto|ted)\b/;

const centavos = (l) => Math.round(l.bruto.valor * 100);
const distanciaEmDias = (a, b) => Math.abs(Date.parse(a.bruto.dia) - Date.parse(b.bruto.dia)) / 86400000;

/** EC-8: sem dono informado, todas as contas são da mesma pessoa. */
const mesmoDono = (a, b) => String(a.conta?.usuario_id) === String(b.conta?.usuario_id);

const agruparPorValor = (lista) => {
    const mapa = new Map();
    for (const item of lista) {
        const chave = centavos(item);
        if (!mapa.has(chave)) mapa.set(chave, []);
        mapa.get(chave).push(item);
    }
    return mapa;
};

/** RP-4, lado do cartão: crédito com categoria de compra é estorno, não pagamento. */
const ehPagamentoNoCartao = ({ bruto, texto }) => {
    if (bruto.direcao !== 'entrada') return false;
    if (cat.ehPagamentoDeCartao(bruto.categoriaId)) return true;
    if (/^(ESTORNO|CASHBACK)$/.test(bruto.operacao || '')) return false;
    if (/^PAGAMENTO(_FATURA)?$/.test(bruto.operacao || '')) return true;
    return cat.ehGenerica(bruto.categoriaId) && RE_PAGAMENTO.test(texto) && !RE_ESTORNO.test(texto);
};

/** RP-4, lado da conta: o débito se apresenta como pagamento de fatura de cartão. */
const pareceFatura = ({ bruto, texto }) => {
    if (cat.ehPagamentoDeCartao(bruto.categoriaId) || bruto.operacao === 'PAGAMENTO_FATURA') return true;
    if (RE_FATURA_DE_CARTAO.test(texto) && !RE_COMPRA_DEBITO.test(texto)) return true;
    if (!cat.ehGenerica(bruto.categoriaId) || !RE_FATURA.test(texto) || RE_COMPRA_DEBITO.test(texto)) return false;
    // "Pagamento fatura Claro" é conta de consumo, a menos que diga cartão.
    return /\bcartao\b/.test(texto) || !/^(gastos_fixos|Assinaturas)/.test(sugerirCategoria(texto));
};

/** Reembolso devolve um pagamento a terceiro: nunca é a outra perna de uma transferência própria. */
const pareceTransferencia = ({ bruto, texto }) => !RE_REEMBOLSO.test(texto)
    && (RE_TRANSFERENCIA.test(texto) || /^(PIX|TED|DOC|TRANSFERENCIA_MESMA_INSTITUICAO)$/.test(bruto.operacao || ''));

const ehAplicacaoOuResgate = ({ bruto, texto }) => {
    if (cat.ehInvestimento(bruto.categoriaId)) return true;
    if (cat.ehProvento(bruto.categoriaId)) return false;
    if (/^(APLIC|RESGATE)/.test(bruto.operacao || '')) return true;
    return cat.ehGenerica(bruto.categoriaId) && RE_APLICACAO.test(texto) && !RE_NAO_APLICACAO.test(texto);
};

/**
 * RP-4: casa cada pagamento recebido no cartão com um débito em conta, 1:1, pelo mais próximo.
 * Primeiro entre os que se apresentam como fatura; depois, só se houver um único débito genérico
 * de mesmo valor (fatura paga por Pix ou boleto).
 *
 * Uma pessoa pode pagar a fatura da outra, mas só o débito que se diz fatura prova isso: o
 * genérico vale apenas na conta de quem tem o cartão.
 *
 * @returns {Set<object>} pagamentos do cartão que já têm o seu débito
 */
const casarFaturas = (pagamentos, debitos, marcar) => {
    const porValor = agruparPorValor(debitos);
    const usados = new Set();
    const explicados = new Set();
    const pendentes = [];
    const casar = (pagamento, debito) => { usados.add(debito); explicados.add(pagamento); marcar(debito); };
    const candidatosDe = (p) => (porValor.get(centavos(p)) || [])
        .filter((d) => !usados.has(d) && distanciaEmDias(p, d) <= DIAS_FATURA);

    for (const pagamento of pagamentos) {
        const [melhor] = candidatosDe(pagamento).filter(pareceFatura)
            .sort((a, b) => Number(mesmoDono(pagamento, b)) - Number(mesmoDono(pagamento, a))
                || distanciaEmDias(pagamento, a) - distanciaEmDias(pagamento, b));
        if (melhor) casar(pagamento, melhor); else pendentes.push(pagamento);
    }
    for (const pagamento of pendentes) {
        const genericos = candidatosDe(pagamento)
            .filter((d) => mesmoDono(pagamento, d) && cat.ehGenerica(d.bruto.categoriaId) && RE_PAGAMENTO_GENERICO.test(d.texto));
        if (genericos.length === 1) casar(pagamento, genericos[0]);
    }
    return explicados;
};

/** Nome de quem está do outro lado, só letras: "Pix enviado Loja S.A" → "lojasa". */
const contraparte = ({ texto }) => texto.replace(RE_PALAVRAS_DE_OPERACAO, ' ').replace(/[^a-z]/g, '');

/** O banco corta o nome em tamanhos diferentes, então um pode ser o começo do outro. */
const mesmaContraparte = (a, b) => {
    const [curto, longo] = [contraparte(a), contraparte(b)].sort((x, y) => x.length - y.length);
    return curto.length >= MIN_CONTRAPARTE && longo.startsWith(curto);
};

/**
 * RP-20: o próprio banco diz que devolveu ("Pix devolvido", "Estorno", "Reembolso de pagamento"). Quem recebeu um
 * Pix com essa palavra no texto só recebeu.
 */
const ehDevolucaoDoBanco = ({ bruto, texto }) => bruto.direcao === 'entrada' && RE_REEMBOLSO.test(texto)
    && !/\brecebid[oa]\b/.test(texto);

/** Mais recente primeiro. O ID desempata, para a ordem de leitura não mudar o resultado. */
const porMaisRecente = (a, b) => b.bruto.dia.localeCompare(a.bruto.dia)
    || String(a.idExterno).localeCompare(String(b.idExterno));

/**
 * RP-20: o pagamento que cada devolução desfaz, para ela abater a mesma categoria: o último, antes dela, para o
 * mesmo nome. Sem nome, o de mesmo valor em poucos dias, um para um.
 * @returns {Map<string, object>} idExterno da devolução → pagamento
 */
const acharPagamentosDevolvidos = (devolucoes, pagamentos) => {
    const usados = new Set();
    const origens = new Map();
    for (const devolucao of [...devolucoes].sort((a, b) => porMaisRecente(b, a))) {
        const semNome = contraparte(devolucao).length < MIN_CONTRAPARTE;
        const [origem] = pagamentos
            .filter((p) => String(p.contaId) === String(devolucao.contaId) && p.bruto.dia <= devolucao.bruto.dia
                && (semNome
                    ? !usados.has(p) && centavos(p) === centavos(devolucao)
                        && distanciaEmDias(p, devolucao) <= DIAS_ESTORNO_SEM_NOME
                    : centavos(p) >= centavos(devolucao) && mesmaContraparte(p, devolucao)
                        && distanciaEmDias(p, devolucao) <= DIAS_REEMBOLSO))
            .sort(porMaisRecente);
        if (origem) { usados.add(origem); origens.set(devolucao.idExterno, origem); }
    }
    return origens;
};

/**
 * RP-19: reembolso integral anula o pagamento, 1:1, pelo pagamento anterior mais próximo. Exige
 * mesma conta, valor e contraparte; o parcial ou sem nome só abate o gasto (RP-20).
 *
 * @returns {Set<object>} pagamentos anulados
 */
const casarReembolsos = (candidatos, marcar) => {
    const porValor = agruparPorValor(candidatos.filter((l) => l.bruto.direcao === 'saida'));
    const usados = new Set();
    const reembolsos = candidatos
        .filter((l) => l.bruto.direcao === 'entrada' && RE_REEMBOLSO.test(l.texto))
        .sort((a, b) => a.bruto.dia.localeCompare(b.bruto.dia));
    for (const reembolso of reembolsos) {
        const [pagamento] = (porValor.get(centavos(reembolso)) || [])
            .filter((p) => !usados.has(p)
                && String(p.contaId) === String(reembolso.contaId)
                && p.bruto.dia <= reembolso.bruto.dia
                && distanciaEmDias(p, reembolso) <= DIAS_REEMBOLSO
                && mesmaContraparte(p, reembolso))
            .sort((a, b) => b.bruto.dia.localeCompare(a.bruto.dia));
        if (pagamento) { usados.add(pagamento); marcar(pagamento); marcar(reembolso); }
    }
    return usados;
};

/**
 * EC-8: a outra ponta de um lançamento comprovado entre os dois, para o banco que não informa
 * documento. Só casa se houver uma única candidata e nenhuma ponta já comprovada do outro lado.
 */
const casarComprovados = (comprovados, candidatos, marcar) => {
    const porValor = agruparPorValor(candidatos);
    const usados = new Set();
    const ehOutraPonta = (a, b) => a.bruto.direcao !== b.bruto.direcao && !mesmoDono(a, b)
        && centavos(a) === centavos(b) && distanciaEmDias(a, b) <= DIAS_ENTRE_CONTAS;
    for (const item of comprovados) {
        if (comprovados.some((outro) => ehOutraPonta(item, outro))) continue;
        const pontas = (porValor.get(centavos(item)) || []).filter((c) => !usados.has(c) && ehOutraPonta(item, c));
        if (pontas.length === 1) { usados.add(pontas[0]); marcar(pontas[0]); }
    }
};

/**
 * RP-5: par único de mesmo valor entre contas da mesma pessoa. Ambiguidade não classifica. Entre
 * as duas pessoas, valor igual é coincidência até prova em contrário (EC-8).
 */
const casarEntreContas = (candidatos, marcar) => {
    for (const grupo of agruparPorValor(candidatos).values()) {
        const paresDe = (l) => grupo.filter((o) =>
            o.bruto.direcao !== l.bruto.direcao
            && String(o.contaId) !== String(l.contaId)
            && mesmoDono(o, l)
            && distanciaEmDias(o, l) <= DIAS_ENTRE_CONTAS);
        for (const saida of grupo.filter((l) => l.bruto.direcao === 'saida')) {
            const pares = paresDe(saida);
            if (pares.length === 1 && paresDe(pares[0]).length === 1) {
                marcar(saida);
                marcar(pares[0]);
            }
        }
    }
};

/**
 * Classifica o conjunto inteiro de lançamentos da Pluggy de um usuário ou do espaço.
 *
 * Recebe todos, e não só os da conexão sincronizada, porque o par de uma fatura ou de uma
 * transferência pode estar em outro banco. O que o usuário excluiu continua participando: o
 * fato existe no banco, e apagar uma perna não transforma a outra em receita.
 *
 * @param {Array<{ idExterno, contaId, bruto, categoriaEscolhida?: string }>} lancamentos - `categoriaEscolhida` é
 *   a que a pessoa deu à mão, que a devolução daquele pagamento acompanha
 * @param {Map<string, { tipo: string, conexaoId: *, usuario_id?: * }>} contas - por contaId
 * @param {Set<string>} [ignorarPares] - idExterno dos que o usuário já classificou à mão
 * @returns {Map<string, { tipo: string, direcao: string, categoria: string }>} por idExterno
 */
const classificar = (lancamentos, contas, ignorarPares = new Set()) => {
    const itens = lancamentos.map((l) => ({
        idExterno: l.idExterno,
        contaId: l.contaId,
        bruto: l.bruto,
        categoriaEscolhida: l.categoriaEscolhida,
        texto: normalizarDescricao(l.bruto.descricao),
        conta: contas.get(String(l.contaId)),
    }));
    const transferencias = new Map();
    const marcar = (item, categoria = CATEGORIA_TRANSFERENCIA) => transferencias.set(item.idExterno, categoria);
    const livre = (item) => !transferencias.has(item.idExterno) && !ignorarPares.has(item.idExterno);

    const doCartao = itens.filter((i) => i.conta?.tipo === 'cartao');
    const daConta = itens.filter((i) => i.conta && i.conta.tipo !== 'cartao');

    // RP-6 e titularidade: o próprio lançamento já diz o que é.
    for (const item of daConta) {
        if (ehAplicacaoOuResgate(item)) marcar(item, CATEGORIA_INVESTIMENTOS);
        else if (cat.ehMesmaTitularidade(item.bruto.categoriaId) || item.bruto.mesmoTitular
            || item.bruto.contraparteMembro) marcar(item);
    }

    // RP-4
    const pagamentos = doCartao.filter(ehPagamentoNoCartao);
    pagamentos.forEach((p) => marcar(p));
    const conexoesComCartao = new Set([...contas.values()]
        .filter((c) => c.tipo === 'cartao' && c.ativo !== false).map((c) => String(c.conexaoId)));
    const debitos = daConta.filter((i) => i.bruto.direcao === 'saida' && livre(i));
    const explicados = casarFaturas(pagamentos, debitos, marcar);
    // Se o cartão deste banco já recebeu o pagamento do ciclo por outro débito, este é de um cartão que não está
    // conectado: aqui ele é o único registro do gasto, então continua despesa.
    const jaPagoPorOutro = (debito) => {
        const doCiclo = pagamentos.filter((p) => String(p.conta.conexaoId) === String(debito.conta.conexaoId)
            && distanciaEmDias(p, debito) <= DIAS_CICLO);
        return doCiclo.length > 0 && doCiclo.every((p) => explicados.has(p));
    };
    for (const debito of debitos) {
        if (livre(debito) && conexoesComCartao.has(String(debito.conta.conexaoId)) && pareceFatura(debito)
            && !jaPagoPorOutro(debito)) marcar(debito);
    }

    // EC-8, antes da RP-5: a ponta sem documento é da outra pessoa, não de um par próprio.
    casarComprovados(
        daConta.filter((i) => i.bruto.contraparteMembro),
        daConta.filter((i) => livre(i) && pareceTransferencia(i)),
        marcar,
    );

    // RP-19, antes da RP-5: o que foi reembolsado não pode sobrar como par de outra conta.
    const anulados = casarReembolsos(daConta.filter(livre), marcar);

    // RP-5
    casarEntreContas(daConta.filter((i) => livre(i) && pareceTransferencia(i)), marcar);

    // RP-20: o que o banco devolveu abate o gasto, na categoria do pagamento. Devolução de transferência é transferência.
    const devolucoes = new Set(daConta.filter((i) => !transferencias.has(i.idExterno) && ehDevolucaoDoBanco(i)));
    const origens = acharPagamentosDevolvidos(
        devolucoes, daConta.filter((i) => i.bruto.direcao === 'saida' && !anulados.has(i)),
    );
    for (const devolucao of devolucoes) {
        const origem = origens.get(devolucao.idExterno);
        const categoria = origem && (transferencias.get(origem.idExterno) || origem.categoriaEscolhida);
        if (ehCategoriaDeTransferencia(categoria)) marcar(devolucao, categoria);
    }

    return new Map(itens.map((item) => {
        const categoriaTransferencia = transferencias.get(item.idExterno);
        const abateGasto = item.conta?.tipo === 'cartao' || devolucoes.has(item);
        const origem = origens.get(item.idExterno) || item;
        return [item.idExterno, {
            tipo: categoriaTransferencia ? 'transferencia' : tipoDoBanco(item.bruto.direcao, abateGasto),
            direcao: item.bruto.direcao,
            categoria: categoriaTransferencia || (origem !== item && origem.categoriaEscolhida)
                || cat.categoriaDoApp(origem.bruto.categoriaId, origem.texto),
        }];
    }));
};

/** O lançamento do cartão, visto só pelos fatos do banco, é o pagamento de uma fatura? */
const ehPagamentoDeFatura = (bruto) => ehPagamentoNoCartao({ bruto, texto: normalizarDescricao(bruto.descricao) });

module.exports = { classificar, ehPagamentoDeFatura };
