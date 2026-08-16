// Módulo: validators
// Responsabilidade: Funções puras de validação de entrada, reutilizadas por controllers e testes.
//   Centralizar aqui evita duplicação e facilita manutenção das regras de negócio.
// Depende de: (nada — sem efeitos colaterais)

'use strict';

const mongoose = require('mongoose');
const { TIPOS_VALIDOS } = require('../models/Investment');

/** Tipos de destino válidos para roteamento de aporte. */
const DESTINO_TIPOS_VALIDOS = ['cofrinho', 'ativo'];

/**
 * Valida se uma string está no formato "YYYY-MM".
 * @param {*} valor
 * @returns {boolean}
 */
const competenciaEhValida = (valor) => /^\d{4}-\d{2}$/.test(String(valor ?? ''));

/**
 * Valida se o tipo de ativo está na lista permitida.
 * @param {*} tipo
 * @returns {boolean}
 */
const tipoInvestimentoEhValido = (tipo) => TIPOS_VALIDOS.includes(tipo);

/**
 * Valida se o valor é um número finito maior que zero.
 * @param {*} valor
 * @returns {boolean}
 */
const valorPositivo = (valor) => {
    const n = Number(valor);
    return Number.isFinite(n) && n > 0;
};

/**
 * Valida se o valor é um número finito maior ou igual a zero.
 * @param {*} valor
 * @returns {boolean}
 */
const valorNaoNegativo = (valor) => {
    const n = Number(valor);
    return Number.isFinite(n) && n >= 0;
};

/**
 * Valida cor hexadecimal no formato #rrggbb.
 * @param {*} cor
 * @returns {boolean}
 */
const corHexEhValida = (cor) => /^#[0-9a-fA-F]{6}$/.test(String(cor ?? ''));

/**
 * Valida se um prazo é nulo/vazio ou está no formato "YYYY-MM".
 * @param {*} prazo
 * @returns {boolean}
 */
const prazoEhValido = (prazo) => !prazo || /^\d{4}-\d{2}$/.test(String(prazo));

/**
 * Valida se uma string não está vazia após trim.
 * @param {*} valor
 * @param {number} [max=120]
 * @returns {boolean}
 */
const stringObrigatoria = (valor, max = 120) => {
    const s = String(valor ?? '').trim();
    return s.length > 0 && s.length <= max;
};

/**
 * Sanitiza e converte `valor` para Number arredondado a 2 casas decimais.
 * Retorna 0 para entradas inválidas.
 * @param {*} valor
 * @returns {number}
 */
const sanitizarValor = (valor) => {
    const n = Number(valor);
    if (!Number.isFinite(n)) return 0;
    return Math.round(n * 100) / 100;
};

/**
 * Valida se o tipo de destino de um aporte está na lista permitida.
 * @param {*} tipo
 * @returns {boolean}
 */
const destinoTipoEhValido = (tipo) => DESTINO_TIPOS_VALIDOS.includes(tipo);

/**
 * Valida a coerência entre o tipo de destino e o tipo da transação (RW-2).
 * - Cofrinho: aceita 'despesa' (depósito) e 'receita' (saque).
 * - Ativo: aceita SOMENTE 'despesa' (aporte); 'receita' em ativo é inválido.
 * @param {*} destinoTipo
 * @param {*} tipoTransacao
 * @returns {boolean}
 */
const movimentoCoerente = (destinoTipo, tipoTransacao) => {
    if (destinoTipo === 'cofrinho') {
        return tipoTransacao === 'despesa' || tipoTransacao === 'receita';
    }
    if (destinoTipo === 'ativo') {
        return tipoTransacao === 'despesa';
    }
    return false;
};

/**
 * Valida a estrutura de uma referência de investimento: tipo de destino válido
 * e `destinoId` é um ObjectId válido.
 * @param {{ destinoTipo: *, destinoId: * }} [ref]
 * @returns {boolean}
 */
const refInvestimentoEhValida = (ref) => {
    if (!ref || typeof ref !== 'object') return false;
    const { destinoTipo, destinoId } = ref;
    return destinoTipoEhValido(destinoTipo) && mongoose.Types.ObjectId.isValid(destinoId);
};

/**
 * Valida se o percentual de sugestão está em (0, 1] (RM-2).
 * Zero é inválido, 1 é válido, acima de 1 é inválido, não-número é inválido.
 * @param {*} p
 * @returns {boolean}
 */
const percentualSugestaoValido = (p) => {
    const n = Number(p);
    return Number.isFinite(n) && n > 0 && n <= 1;
};

/**
 * Calcula a sugestão mensal de investimento = renda × percentual, arredondada.
 * @param {*} rendaMensal
 * @param {*} percentual
 * @returns {number}
 */
const sugestaoMensal = (rendaMensal, percentual) =>
    sanitizarValor(Number(rendaMensal) * Number(percentual));

/**
 * Saldo pré-existente de um ativo cujo `saldoBase` ficou 0 indevidamente.
 *
 * A projeção é `valor = saldoBase + Σ contribuições vinculadas`. Um ativo criado pelo
 * formulário nascia com `valor` preenchido e `saldoBase` 0, o que fazia o primeiro
 * recálculo apagar o valor inicial. O saldo que não veio do ledger é a diferença.
 *
 * Retorna 0 quando não há nada a reparar — o que torna a migração idempotente e
 * preserva os ativos criados na hora pelo roteamento de aportes (nesses, `saldoBase` 0
 * é legítimo porque o `valor` inteiro vem das transações, logo a diferença é 0).
 *
 * @param {*} valor            - `valor` atual do ativo
 * @param {*} somaContribuicoes - Σ das contribuições vinculadas (despesa +, receita −)
 * @returns {number} novo `saldoBase` (≥ 0)
 */
const saldoBaseReparado = (valor, somaContribuicoes) => {
    const diferenca = sanitizarValor(Number(valor) - Number(somaContribuicoes));
    return diferenca > 0 ? diferenca : 0;
};

module.exports = {
    competenciaEhValida,
    tipoInvestimentoEhValido,
    valorPositivo,
    valorNaoNegativo,
    corHexEhValida,
    prazoEhValido,
    stringObrigatoria,
    sanitizarValor,
    destinoTipoEhValido,
    movimentoCoerente,
    refInvestimentoEhValida,
    percentualSugestaoValido,
    sugestaoMensal,
    saldoBaseReparado,
};
