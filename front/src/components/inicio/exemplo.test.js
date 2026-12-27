// Testes: o mês de exemplo da página inicial
// Domínio: Orçamento: os números inventados contam uma história só, com a mesma conta da tela Mês.

import { describe, expect, it } from 'vitest';
import { cabeNoMes, CONTAS, JUNTOS, LUZ, MES, PAGOU, PARTES, RESTA_EM_LAZER } from './exemplo';

const somar = (valores) => Math.round(valores.reduce((t, v) => t + v, 0) * 100) / 100;

describe('Mês de exemplo', () => {
  it('o que cada um pagou soma o total, e as três partes também', () => {
    expect(somar([PAGOU.ana, PAGOU.beto])).toBe(JUNTOS);
    expect(somar(Object.values(PARTES))).toBe(JUNTOS);
    expect(JUNTOS).toBe(4762);
  });
  it('aluguel, luz e internet são as contas fixas, e nenhuma conta avulsa passa da sua categoria', () => {
    const fixas = MES.find((i) => i.categoria === 'Contas fixas');
    expect(somar([LUZ, ...CONTAS.filter((c) => c.de === 'casa').map((c) => c.valor)])).toBe(fixas.ana + fixas.beto);
    expect(CONTAS.find((c) => c.nome === 'Gasolina').valor).toBeLessThanOrEqual(MES.find((i) => i.categoria === 'Transporte').beto);
  });
  it('resta em Lazer o que a conversa promete', () => expect(RESTA_EM_LAZER).toBe(140));
});

describe('Cabe no mês?', () => {
  it('sobra o limite menos o gasto dos dois e as assinaturas que ainda vão cair, dividido pelos dias que faltam', () => {
    expect(cabeNoMes()).toEqual({ resta: 2100, passou: 0, porDia: 150 });
    expect(cabeNoMes(700)).toEqual({ resta: 1400, passou: 0, porDia: 100 });
  });
  it('no limite exato ainda cabe; acima dele diz quanto passou, sem sobra negativa', () => {
    expect(cabeNoMes(2100)).toEqual({ resta: 0, passou: 0, porDia: 0 });
    expect(cabeNoMes(2400)).toEqual({ resta: 0, passou: 300, porDia: 0 });
  });
});
