import { describe, it, expect } from 'vitest';
import { areaComum, montarCirculos } from './encontro';

const area = (r) => Math.PI * r * r;
const comum = (c) => areaComum(c.ra, c.rb, c.xb - c.xa);

describe('encontro — os dois círculos em escala', () => {
  it('a área de cada círculo é o que a pessoa pagou mais a casa, e a interseção é a casa', () => {
    const c = montarCirculos({ a: 1900, b: 1700, casa: 2600 });
    expect(area(c.ra) / area(c.rb)).toBeCloseTo(4500 / 4300, 5);
    expect(comum(c) / area(c.ra)).toBeCloseTo(2600 / 4500, 4);
    expect(c.cabeTexto).toBe(true);
  });

  it('sem contas da casa, os círculos só se encostam', () => {
    const c = montarCirculos({ a: 500, b: 100, casa: 0 });
    expect(comum(c)).toBeCloseTo(0, 0);
    expect(c.largura).toBeCloseTo(2 * c.ra + 2 * c.rb, 0);
    expect(c.cabeTexto).toBe(false);
  });

  it('quem não gastou só para si fica inteiro dentro da casa, sem sair do desenho', () => {
    const c = montarCirculos({ a: 0, b: 900, casa: 300 });
    expect(comum(c)).toBeCloseTo(area(c.ra), 0);
    expect(c.xa - c.ra).toBeGreaterThanOrEqual(-0.01);
    expect(c.largura).toBeCloseTo(2 * c.rb, 1);
  });

  it('só uma pessoa gastou: sobra um círculo', () => {
    const c = montarCirculos({ a: 900, b: 0, casa: 0 });
    expect([c.ra, c.rb]).toEqual([150, 0]);
    expect(c.largura).toBeCloseTo(300, 0);
  });

  it('interseção pequena não recebe o texto dentro dela', () => {
    expect(montarCirculos({ a: 5000, b: 5000, casa: 40 }).cabeTexto).toBe(false);
  });

  it('sem gasto, ou só com estorno, não há o que desenhar', () => {
    expect(montarCirculos({ a: 0, b: 0, casa: 0 })).toBeNull();
    expect(montarCirculos({ a: -30, b: 0, casa: 0 })).toBeNull();
  });
});
