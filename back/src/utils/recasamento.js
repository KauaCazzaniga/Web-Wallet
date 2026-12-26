// Util: recasamento
// Responsabilidade: reconhecer contas e lançamentos já gravados quando a Pluggy devolve IDs novos,
//   o que acontece a cada reconexão do banco (RP-17). Puro.
// Depende de: utils/pluggyMapper

'use strict';

const { assinaturaDoLancamento } = require('./pluggyMapper');

const mesmoNumero = (a, b) => (a.chaveNumero && b.chaveNumero
    ? a.chaveNumero === b.chaveNumero
    : Boolean(a.numeroFinal) && a.numeroFinal === b.numeroFinal);

const mesmaConta = (a, b) => a.banco === b.banco && a.tipo === b.tipo && mesmoNumero(a, b);

/**
 * Casa contas recebidas com ID desconhecido a contas gravadas que ficaram sem par.
 *
 * O nome desempata: um banco pode ter "Investimentos" e "Banking" sob o mesmo número. Se ainda
 * restar dúvida, não casa, porque juntar duas contas misturaria os lançamentos sem volta.
 *
 * @param {Array<object>} recebidas - contas do domínio com idExterno ainda não gravado
 * @param {Array<object>} orfas - contas gravadas cujo idExterno não veio nesta leitura
 * @returns {Map<string, object>} idExterno recebido → conta gravada
 */
const recasarContas = (recebidas, orfas) => {
    const pares = new Map();
    const usadas = new Set();
    const tentar = (criterio) => {
        const livres = recebidas.filter((r) => !pares.has(r.idExterno));
        const disponiveis = orfas.filter((o) => !usadas.has(o));
        for (const recebida of livres) {
            const candidatas = disponiveis.filter((o) => criterio(recebida, o));
            if (candidatas.length !== 1) continue;
            if (livres.filter((r) => criterio(r, candidatas[0])).length !== 1) continue;
            pares.set(recebida.idExterno, candidatas[0]);
            usadas.add(candidatas[0]);
        }
    };
    tentar((r, o) => mesmaConta(r, o) && r.nome === o.nome);
    tentar(mesmaConta);
    return pares;
};

const agrupar = (lista, chaveDe) => {
    const mapa = new Map();
    for (const item of lista) {
        const chave = chaveDe(item);
        if (!chave) continue;
        if (!mapa.has(chave)) mapa.set(chave, []);
        mapa.get(chave).push(item);
    }
    return mapa;
};

/**
 * Casa lançamentos recebidos com ID desconhecido a lançamentos gravados da mesma conta cujo ID
 * não veio na leitura. Usa `idProvedor` quando existe (hoje vem sempre null) e, senão, a
 * assinatura, em correspondência 1:1: três cafés iguais no dia continuam sendo três.
 *
 * @param {Array<object>} recebidos
 * @param {Array<object>} orfaos
 * @returns {Map<string, object>} idExterno recebido → lançamento gravado
 */
const recasarLancamentos = (recebidos, orfaos) => {
    const pares = new Map();
    const usados = new Set();

    const recebidosPorProvedor = agrupar(recebidos, (l) => l.idProvedor);
    const orfaosPorProvedor = agrupar(orfaos, (l) => l.idProvedor);
    for (const [idProvedor, novos] of recebidosPorProvedor) {
        const antigos = orfaosPorProvedor.get(idProvedor) || [];
        // Repetido não identifica: há banco que usa o mesmo código em todas as parcelas.
        if (novos.length !== 1 || antigos.length !== 1) continue;
        pares.set(novos[0].idExterno, antigos[0]);
        usados.add(antigos[0]);
    }

    const filas = agrupar(orfaos.filter((l) => l.bruto && !usados.has(l)), assinaturaDoLancamento);
    for (const recebido of recebidos) {
        if (pares.has(recebido.idExterno)) continue;
        const antigo = filas.get(assinaturaDoLancamento(recebido))?.shift();
        if (antigo) pares.set(recebido.idExterno, antigo);
    }
    return pares;
};

module.exports = { recasarContas, recasarLancamentos };
