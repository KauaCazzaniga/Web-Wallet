// Módulo: tributacao
// Responsabilidade: IR regressivo e IOF sobre o rendimento de renda fixa — o que separa o
//   rendimento bruto acumulado do que de fato entra no bolso. Funções puras, sem I/O.
// Depende de: (nada)

'use strict';

/**
 * Tipos de ativo isentos de IR para pessoa física. LCI/LCA são isentas por lei;
 * a poupança também. Os demais seguem a tabela regressiva.
 */
const TIPOS_ISENTOS_IR = Object.freeze(['LCI', 'LCA', 'Poupança']);

/**
 * Tabela regressiva de IR sobre renda fixa (Lei 11.033/2004), por prazo em dias corridos.
 * A faixa é do **prazo daquele aporte**, não do ativo — dois aportes no mesmo CDB podem
 * cair em faixas diferentes, e é por isso que o cálculo é feito parcela a parcela.
 */
const FAIXAS_IR = Object.freeze([
    { ateDias: 180, aliquota: 0.225 },
    { ateDias: 360, aliquota: 0.20 },
    { ateDias: 720, aliquota: 0.175 },
    { ateDias: Infinity, aliquota: 0.15 },
]);

/**
 * IOF regressivo sobre o **rendimento** em resgates com menos de 30 dias corridos
 * (Decreto 6.306/2007, anexo). Índice = dias corridos − 1; a partir de 30 dias, zero.
 * Percentuais oficiais, do dia 1 (96%) ao dia 30 (0%).
 */
const IOF_POR_DIA = Object.freeze([
    96, 93, 90, 86, 83, 80, 76, 73, 70, 66,
    63, 60, 56, 53, 50, 46, 43, 40, 36, 33,
    30, 26, 23, 20, 16, 13, 10, 6, 3, 0,
]);

/**
 * Alíquota de IR de um aporte pelo seu prazo.
 * @param {number} diasCorridos - prazo decorrido do aporte
 * @param {string} [tipo] - tipo do ativo; isentos devolvem 0
 * @returns {number} fração (0.225 = 22,5%)
 */
const aliquotaIR = (diasCorridos, tipo) => {
    if (TIPOS_ISENTOS_IR.includes(tipo)) return 0;
    const dias = Math.max(0, Math.floor(Number(diasCorridos) || 0));
    const faixa = FAIXAS_IR.find((f) => dias <= f.ateDias);
    return faixa ? faixa.aliquota : 0.15;
};

/**
 * Alíquota de IOF de um aporte pelo seu prazo. Zero a partir de 30 dias corridos.
 * Isentos de IR (LCI/LCA/poupança) também não sofrem IOF neste modelo — LCI/LCA têm
 * carência mínima de 90 dias e a poupança simplesmente não rende antes do aniversário.
 * @param {number} diasCorridos
 * @param {string} [tipo]
 * @returns {number} fração do rendimento (0.96 = 96%)
 */
const aliquotaIOF = (diasCorridos, tipo) => {
    if (TIPOS_ISENTOS_IR.includes(tipo)) return 0;
    const dias = Math.max(0, Math.floor(Number(diasCorridos) || 0));
    if (dias >= 30 || dias <= 0) return 0;
    return IOF_POR_DIA[dias - 1] / 100;
};

/**
 * Tributos sobre o rendimento de um aporte. A ordem importa: o IOF incide sobre o
 * rendimento e o IR sobre o que sobra depois do IOF — inverter superestima o líquido.
 *
 * @param {number} rendimento - rendimento bruto do aporte (≥ 0; negativo vira 0)
 * @param {number} diasCorridos - prazo decorrido do aporte
 * @param {string} [tipo] - tipo do ativo
 * @returns {{ iof: number, ir: number, liquido: number }}
 */
const tributosDoAporte = (rendimento, diasCorridos, tipo) => {
    const bruto = Math.max(0, Number(rendimento) || 0);
    if (bruto === 0) return { iof: 0, ir: 0, liquido: 0 };

    const iof = bruto * aliquotaIOF(diasCorridos, tipo);
    const baseIR = bruto - iof;
    const ir = baseIR * aliquotaIR(diasCorridos, tipo);

    return { iof, ir, liquido: baseIR - ir };
};

module.exports = {
    TIPOS_ISENTOS_IR,
    FAIXAS_IR,
    IOF_POR_DIA,
    aliquotaIR,
    aliquotaIOF,
    tributosDoAporte,
};
