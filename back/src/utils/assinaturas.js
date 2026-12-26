// Util: assinaturas
// Responsabilidade: próxima cobrança de uma assinatura, calculada na resposta (RP-14).
// Depende de: utils/lancamentos

'use strict';

const { diaCivil, dataDoDia, somarMeses } = require('./lancamentos');

/**
 * RP-14: avança uma cobrança vencida até hoje ou depois, sem gravar.
 *
 * Os saltos partem sempre da data original, não da anterior: 31/jan vira 28/fev e depois
 * 31/mar. Encadear deixaria a cobrança presa no dia 28.
 *
 * @param {Date|string} data
 * @param {'mensal'|'anual'} ciclo
 * @param {Date} [hoje]
 * @returns {Date|*} a própria entrada quando não vencida ou inválida
 */
const proximaCobranca = (data, ciclo, hoje = new Date()) => {
    const origem = diaCivil(data);
    const diaHoje = diaCivil(hoje);
    if (!origem || origem >= diaHoje) return data;

    const passo = ciclo === 'anual' ? 12 : 1;
    const [anoO, mesO] = origem.split('-').map(Number);
    const [anoH, mesH] = diaHoje.split('-').map(Number);
    let saltos = Math.max(1, Math.floor(((anoH - anoO) * 12 + (mesH - mesO)) / passo));
    let dia = somarMeses(origem, saltos * passo);
    while (dia < diaHoje) {
        saltos += 1;
        dia = somarMeses(origem, saltos * passo);
    }
    return dataDoDia(dia);
};

module.exports = { proximaCobranca };
