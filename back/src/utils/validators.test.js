// Testes: validators (funções puras de domínio)
// Responsabilidade: validar as regras de negócio puras reutilizadas por controllers.
// Depende de: ../utils/validators, mongoose (apenas para gerar ObjectId válido nos testes).
// Rodar: vitest run (npm run test em back/src)

import { describe, it } from 'vitest';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

import validators from './validators';

const {
    destinoTipoEhValido,
    movimentoCoerente,
    refInvestimentoEhValida,
    percentualSugestaoValido,
    sugestaoMensal,
} = validators;

describe('Validadores de roteamento de investimento', () => {
    it('destinoTipoEhValido aceita cofrinho e ativo e rejeita o resto', () => {
        assert.equal(destinoTipoEhValido('cofrinho'), true);
        assert.equal(destinoTipoEhValido('ativo'), true);
        assert.equal(destinoTipoEhValido('carteira'), false);
        assert.equal(destinoTipoEhValido(''), false);
        assert.equal(destinoTipoEhValido(null), false);
        assert.equal(destinoTipoEhValido(undefined), false);
    });

    it('movimentoCoerente exige despesa para depósito de cofrinho', () => {
        assert.equal(movimentoCoerente('cofrinho', 'despesa'), true);
    });

    it('movimentoCoerente exige receita para saque de cofrinho', () => {
        assert.equal(movimentoCoerente('cofrinho', 'receita'), true);
    });

    it('movimentoCoerente rejeita receita em ativo', () => {
        assert.equal(movimentoCoerente('ativo', 'receita'), false);
        // ativo aceita somente despesa (aporte)
        assert.equal(movimentoCoerente('ativo', 'despesa'), true);
    });

    it('refInvestimentoEhValida rejeita destinoId que não é ObjectId', () => {
        const idValido = new mongoose.Types.ObjectId().toString();
        assert.equal(refInvestimentoEhValida({ destinoTipo: 'cofrinho', destinoId: idValido }), true);
        assert.equal(refInvestimentoEhValida({ destinoTipo: 'ativo', destinoId: idValido }), true);
        // destinoId inválido
        assert.equal(refInvestimentoEhValida({ destinoTipo: 'cofrinho', destinoId: 'abc' }), false);
        // destinoTipo inválido mesmo com id válido
        assert.equal(refInvestimentoEhValida({ destinoTipo: 'carteira', destinoId: idValido }), false);
        // estrutura ausente
        assert.equal(refInvestimentoEhValida(null), false);
        assert.equal(refInvestimentoEhValida(undefined), false);
    });

    it('percentualSugestaoValido aceita 0.10 e rejeita 0 e valores acima de 1', () => {
        assert.equal(percentualSugestaoValido(0.1), true);
        assert.equal(percentualSugestaoValido(1), true);
        assert.equal(percentualSugestaoValido(0), false);
        assert.equal(percentualSugestaoValido(1.5), false);
        assert.equal(percentualSugestaoValido(-0.1), false);
        assert.equal(percentualSugestaoValido('abc'), false);
        assert.equal(percentualSugestaoValido(null), false);
    });

    it('sugestaoMensal calcula renda × percentual arredondado', () => {
        assert.equal(sugestaoMensal(5000, 0.1), 500);
        // arredonda para 2 casas decimais
        assert.equal(sugestaoMensal(3333.33, 1), 3333.33);
        assert.equal(sugestaoMensal(1000.555, 0.1), 100.06);
        // entradas inválidas resultam em 0 (via sanitizarValor)
        assert.equal(sugestaoMensal('abc', 0.1), 0);
    });
});
