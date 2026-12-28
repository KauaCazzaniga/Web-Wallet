// Testes: utils/movimentos
// Domínio: como cada transação conta no mês (RP-9 e RP-20).

import { describe, it, expect } from 'vitest';
import { calcularTotais, direcaoDe, rotuloTipo, valorComoDespesa } from './movimentos';

describe('calcularTotais — resultado do mês (RP-9)', () => {
  it('transferência fica fora de receitas, despesas e resultado', () => {
    expect(calcularTotais([
      { tipo: 'receita', valor: 5000 },
      { tipo: 'despesa', valor: 1200 },
      { tipo: 'transferencia', direcao: 'saida', valor: 900 },
      { tipo: 'transferencia', direcao: 'entrada', valor: 300 },
    ])).toEqual({ receitas: 5000, despesas: 1200, resultado: 3800 });
  });

  it('tipo desconhecido não é presumido como despesa', () => {
    expect(calcularTotais([{ tipo: 'novo', valor: 10 }, { valor: 10 }]).despesas).toBe(0);
  });

  it('resultado pode ser negativo e sai arredondado em centavos', () => {
    expect(calcularTotais([{ tipo: 'despesa', valor: 0.1 }, { tipo: 'despesa', valor: 0.2 }]).resultado).toBe(-0.3);
  });

  it('mês sem transações tem resultado zero', () => {
    expect(calcularTotais(undefined)).toEqual({ receitas: 0, despesas: 0, resultado: 0 });
  });
});

describe('estorno de cartão (RP-20)', () => {
  const estorno = { tipo: 'despesa', direcao: 'entrada', valor: 40 };

  it('abate das despesas em vez de contar como receita', () => {
    expect(calcularTotais([{ tipo: 'despesa', direcao: 'saida', valor: 100 }, estorno]))
      .toEqual({ receitas: 0, despesas: 60, resultado: -60 });
  });

  it('despesa sem direção (dado antigo) continua sendo gasto', () => {
    expect(valorComoDespesa({ tipo: 'despesa', valor: 10 })).toBe(10);
    expect(valorComoDespesa({ tipo: 'receita', direcao: 'entrada', valor: 10 })).toBe(0);
  });

  it('é nomeado como devolução', () => {
    expect(rotuloTipo(estorno)).toBe('Devolução');
  });
});

describe('direcaoDe — sentido do dinheiro', () => {
  it('deduz a direção de registros antigos pelo tipo', () => {
    expect(direcaoDe({ tipo: 'receita' })).toBe('entrada');
    expect(direcaoDe({ tipo: 'despesa' })).toBe('saida');
  });

  it('não chuta a direção de uma transferência sem ela', () => {
    expect(direcaoDe({ tipo: 'transferencia' })).toBeNull();
  });
});

describe('rotuloTipo — nome usado na lista e nas exportações', () => {
  it('nunca chama transferência de despesa', () => {
    expect(rotuloTipo({ tipo: 'transferencia', direcao: 'saida' })).toBe('Transferência enviada');
    expect(rotuloTipo({ tipo: 'transferencia', direcao: 'entrada' })).toBe('Transferência recebida');
    expect(rotuloTipo({ tipo: 'transferencia' })).toBe('Transferência');
  });

  it('mantém receita e despesa', () => {
    expect(rotuloTipo({ tipo: 'receita' })).toBe('Receita');
    expect(rotuloTipo({ tipo: 'despesa' })).toBe('Despesa');
  });
});
