// Testes: contas de cor. O que entra de fora só vira CSS se for uma cor, e o ajuste de contraste é o mínimo.
import { describe, it, expect } from 'vitest';
import { contraste, garantirContraste, hexDeHsl, hexDeOklch, hslDe, normalizarCor, oklchDe } from './cor';

describe('normalizarCor — a única entrada de cor vinda de fora', () => {
  it.each([['#5AA5DC', '#5aa5dc'], ['5aa5dc', '#5aa5dc'], ['  #5aa5dc\n', '#5aa5dc'], ['000000', '#000000']])('aceita %j', (valor, esperado) => {
    expect(normalizarCor(valor)).toBe(esperado);
  });
  it.each([null, undefined, '', 123, {}, ['#5aa5dc'], '#fff', '#5aa5d', '#5aa5dcff', 'red', '#gggggg', '##5aa5dc',
    '#5aa5dc;}body{display:none}', 'url(//exemplo.com)', 'var(--fundo)', '#5aa5dc #5aa5dc', '</style>'])('recusa %j', (valor) => {
    expect(normalizarCor(valor)).toBeNull();
  });
});

describe('conversões', () => {
  const cores = ['#000000', '#ffffff', '#808080', '#ff0000', '#00ff00', '#0000ff', '#ffff00', '#5aa5dc', '#123456'];
  it.each(cores)('%s vai e volta sem mudar, em OKLCH e em HSL', (cor) => {
    expect(hexDeOklch(oklchDe(cor))).toBe(cor);
    const { h, s, l } = hslDe(cor);
    expect(hexDeHsl({ h: h ?? 0, s, l })).toBe(cor);
  });
  it('cor que a tela não mostra perde croma e mantém a claridade e o matiz', () => {
    const pedida = { l: 0.9, c: 0.3, h: 264 };
    const mostrada = oklchDe(hexDeOklch(pedida));
    expect(mostrada.c).toBeLessThan(0.1);
    expect(mostrada.l).toBeCloseTo(0.9, 2);
    expect(Math.abs(mostrada.h - 264)).toBeLessThan(4);
  });
  it('o contraste segue a WCAG', () => {
    expect(contraste('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contraste('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
  });
});

describe('garantirContraste', () => {
  it('cor que já passa volta igual', () => {
    expect(garantirContraste('#28608f', ['#ffffff'], 4.5, 'escurecer')).toBe('#28608f');
  });
  it.each([['#ffff00', '#ffffff', 'escurecer'], ['#1a1a2e', '#111418', 'clarear'], ['#ffffff', '#f0f0f0', 'escurecer'], ['#000000', '#000000', 'clarear']])(
    '%s sobre %s muda só o que falta para 4,5:1', (cor, base, sentido) => {
      const ajustada = garantirContraste(cor, [base], 4.5, sentido);
      expect(contraste(ajustada, base)).toBeGreaterThanOrEqual(4.5);
      expect(contraste(ajustada, base)).toBeLessThan(4.7);
    });
});
