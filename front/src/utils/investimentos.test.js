// Testes: investimentos
// Domínio: Investment — patrimônio é valor mais rendimento, com a parte de cada pessoa.

import { describe, expect, it } from 'vitest';
import { metaDoMes, nomeDoTipo, parteNaCarteira, rendimentoLiquido, resumirCarteira } from './investimentos';

const ativo = (usuario_id, valor, rendimento = 0, extra = {}) => ({ usuario_id, valor, rendimento, ...extra });

describe('carteira', () => {
  it('soma valor e rendimento, no total e por pessoa', () => {
    expect(resumirCarteira([ativo('ana', 1000, 50.1), ativo('bia', 300), ativo('ana', 0.2)]))
      .toEqual({ total: 1350.3, rendimento: 50.1, porPessoa: { ana: 1050.3, bia: 300 } });
  });

  it('carteira vazia vale zero e não divide por zero', () => {
    expect(resumirCarteira([])).toEqual({ total: 0, rendimento: 0, porPessoa: {} });
    expect(parteNaCarteira(ativo('ana', 0), 0)).toBeNull();
    expect(parteNaCarteira(ativo('ana', 300, 50), 1000)).toBe(35);
  });

  it('o líquido só aparece quando é calculado e diferente do bruto', () => {
    expect(rendimentoLiquido(ativo('ana', 1, 100, { rendimentoCalculado: true, rendimentoLiquido: 80 }))).toBe(80);
    expect(rendimentoLiquido(ativo('ana', 1, 100, { rendimentoCalculado: true, rendimentoLiquido: 100 }))).toBeNull();
    expect(rendimentoLiquido(ativo('ana', 1, 100, { rendimentoCalculado: false, rendimentoLiquido: 80 }))).toBeNull();
  });
});

describe('meta do mês (RM-1)', () => {
  it('é a renda vezes o percentual, em centavos', () => {
    expect(metaDoMes('3333.33', 10)).toBe(333.33);
    expect(metaDoMes('', 10)).toBe(0);
  });
});

it('tipo desconhecido, de dado antigo, não quebra a lista', () => {
  expect([nomeDoTipo('Tesouro'), nomeDoTipo('CDB'), nomeDoTipo(undefined)]).toEqual(['Tesouro Direto', 'CDB', 'Outro']);
});
