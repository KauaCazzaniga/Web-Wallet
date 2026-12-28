// Testes: leitura de valores em reais
import { describe, expect, it } from 'vitest';
import { erroDeValor, lerReais, paraCampo } from './dinheiro';

describe('valor digitado do jeito brasileiro', () => {
  it.each([
    ['7.000', 7000], ['2.500', 2500], ['1.234.567', 1234567],
    ['1.234,56', 1234.56], ['7.000,5', 7000.5], ['187,40', 187.4], ['1234,56', 1234.56], ['0,99', 0.99],
    ['R$ 1.850,00', 1850], [' 45 ', 45], ['45,', 45],
  ])('"%s" é %d', (texto, valor) => expect(lerReais(texto)).toBe(valor));

  it('ponto seguido de um ou dois algarismos são centavos, para quem digita como na calculadora', () => {
    expect(lerReais('37.5')).toBe(37.5);
    expect(lerReais('12.90')).toBe(12.9);
  });

  it.each(['', '   ', null, undefined, 'abc', '1.23.4', '12.3456', '1,234', '1,2,3', '-5', '1.23,4'])(
    'não chuta o que não entende: %s', (texto) => expect(lerReais(texto)).toBeNull(),
  );

  it('zero é um valor lido, e não campo vazio', () => expect(lerReais('0')).toBe(0));

  it('mostra no campo o valor lido, com ponto de milhar e centavos', () => {
    expect(paraCampo('7.000')).toBe('7.000,00');
    expect(paraCampo(45.9)).toBe('45,90');
    expect(paraCampo('')).toBe('');
    expect(paraCampo('abc')).toBe('');
  });

  it('ler de volta o que o campo mostra dá o mesmo valor', () => {
    [0.01, 7, 999.99, 1000, 1234567.89].forEach((v) => expect(lerReais(paraCampo(v))).toBe(v));
  });

  it('explica como escrever quando não entende, e pede mais que zero quando entende', () => {
    expect(erroDeValor('1.23.4')).toMatch('1.234,56');
    expect(erroDeValor('0')).toBe('Digite um valor maior que zero.');
    expect(erroDeValor('')).toBe('Digite um valor maior que zero.');
    expect(erroDeValor('7.000')).toBeUndefined();
  });
});
