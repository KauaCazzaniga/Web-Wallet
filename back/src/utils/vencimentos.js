// Util: vencimentos
// Responsabilidade: em que dias um vencimento cai e que avisos já deviam ter saído (CV-3 e CV-5). Puro.
//   A regra gêmea do frontend para os dias é `front/src/utils/vencimentos.js`.
// Depende de: utils/lancamentos

'use strict';

const { somarMeses } = require('./lancamentos');

const REPETICOES = Object.freeze(['unica', 'mensal', 'anual']);
/** Dias antes do vencimento. 0 é no próprio dia. */
const AVISOS_POSSIVEIS = Object.freeze([0, 1, 3, 7]);

const UM_DIA = 86400000;
const PASSO = { mensal: 1, anual: 12 };

const somarDias = (dia, n) => new Date(Date.parse(`${dia}T00:00:00.000Z`) + n * UM_DIA).toISOString().slice(0, 10);
const diasEntre = (de, ate) => Math.round((Date.parse(`${ate}T00:00:00.000Z`) - Date.parse(`${de}T00:00:00.000Z`)) / UM_DIA);

/**
 * CV-3: dias em que o vencimento cai, entre duas datas, inclusive. Cada salto parte da primeira data:
 * dia 31 vira 28 em fevereiro e volta a ser 31 em março.
 * @param {{ data: string, repeticao: 'unica'|'mensal'|'anual' }} vencimento
 * @param {string} de  "YYYY-MM-DD"
 * @param {string} ate "YYYY-MM-DD"
 * @returns {string[]}
 */
const ocorrencias = ({ data, repeticao }, de, ate) => {
    const passo = PASSO[repeticao];
    if (!passo) return data >= de && data <= ate ? [data] : [];
    const [anoD, mesD] = de.split('-').map(Number);
    const [anoO, mesO] = data.split('-').map(Number);
    const dias = [];
    for (let salto = Math.max(0, Math.floor(((anoD - anoO) * 12 + mesD - mesO) / passo)); ; salto += 1) {
        const dia = somarMeses(data, salto * passo);
        if (dia > ate) return dias;
        if (dia >= de) dias.push(dia);
    }
};

const estaPago = (vencimento, dia) => (vencimento.pagos || []).some((p) => p.dia === dia);

/**
 * CV-5: avisos que já deviam ter saído de vencimentos que ainda não passaram. Olhar para trás recupera o
 * dia em que a tarefa falhou e alcança o vencimento criado em cima da hora. Quem chama descarta os enviados.
 * @returns {Array<{ dia: string, dias: number }>} `dias`: qual dos avisos configurados é este
 */
const avisosPendentes = (vencimento, hoje) => {
    const avisos = vencimento.avisos || [];
    if (!avisos.length) return [];
    return ocorrencias(vencimento, hoje, somarDias(hoje, Math.max(...avisos)))
        .filter((dia) => !estaPago(vencimento, dia))
        .flatMap((dia) => avisos.filter((dias) => somarDias(dia, -dias) <= hoje).map((dias) => ({ dia, dias })));
};

module.exports = { REPETICOES, AVISOS_POSSIVEIS, somarDias, diasEntre, ocorrencias, estaPago, avisosPendentes };
