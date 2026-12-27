import { describe, it, expect } from 'vitest';
import { areaComum, contornoDoEncontro, montarCirculos } from './encontro';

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

describe('encontro — o contorno da parte comum', () => {
  it('os dois arcos ligam os mesmos cruzamentos, que ficam na borda dos dois círculos', () => {
    const c = montarCirculos({ a: 1900, b: 1700, casa: 2600 });
    const [arcoA, arcoB] = Object.values(contornoDoEncontro(c)).map((d) => d.match(/-?[\d.]+/g).map(Number));
    // M x y A r r 0 grande sentido x y
    for (const arco of [arcoA, arcoB]) {
      for (const [x, y] of [arco.slice(0, 2), arco.slice(-2)]) {
        expect(Math.hypot(x - c.xa, y - c.y)).toBeCloseTo(c.ra, 0);
        expect(Math.hypot(x - c.xb, y - c.y)).toBeCloseTo(c.rb, 0);
      }
    }
    expect(arcoA[2]).toBe(c.ra);
    expect(arcoB[2]).toBe(c.rb);
    expect(arcoA[6]).not.toBe(arcoB[6]); // um curva para cada lado
  });

  it('círculos separados ou um dentro do outro não têm contorno', () => {
    expect(contornoDoEncontro({ ra: 10, rb: 10, xa: 10, xb: 40, y: 10 })).toBeNull();
    expect(contornoDoEncontro({ ra: 20, rb: 5, xa: 20, xb: 22, y: 20 })).toBeNull();
    expect(contornoDoEncontro({ ra: 20, rb: 20, xa: 20, xb: 20, y: 20 })).toBeNull();
  });
});
