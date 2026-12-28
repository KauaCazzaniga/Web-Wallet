// Testes: o e-mail de vencimentos (CV-5): o que diz e o que não deixa passar.
import { describe, it, expect } from 'vitest';
import { assuntoDosVencimentos, emailDeVencimentos } from './emailAvisos.js';

const luz = { titulo: 'Luz', valor: 180.5, dia: '2026-03-10', faltam: 1 };
const iptu = { titulo: 'IPTU', valor: null, dia: '2026-03-12', faltam: 3 };

describe('CV-5: e-mail de vencimentos', () => {
  it('o assunto diz o que vence e quando, sem o valor', () => {
    expect(assuntoDosVencimentos([luz])).toBe('Luz vence amanhã');
    expect(assuntoDosVencimentos([{ ...luz, faltam: 0 }, iptu])).toBe('Luz vence hoje, e mais 1 vencimento');
    expect(assuntoDosVencimentos([iptu, luz, luz])).toBe('IPTU vence em 3 dias, e mais 2 vencimentos');
  });
  it('o corpo traz cada vencimento, o dia por extenso e o valor quando existe', () => {
    const html = emailDeVencimentos({ name: 'Ana Souza', itens: [luz, iptu] });
    ['Oi, Ana.', 'Luz', 'Vence amanhã, 10 de março', 'R$', '180,50', 'IPTU', 'Vence em 3 dias, 12 de março'].forEach((t) => expect(html).toContain(t));
    expect(html).not.toMatch(/null|undefined|NaN/);
  });
  it('título e nome não viram HTML', () => {
    const html = emailDeVencimentos({ name: '<b>x</b>', itens: [{ ...luz, titulo: '<img src=x onerror="a">' }] });
    expect(html).not.toContain('<img');
    expect(html).not.toContain('<b>');
    expect(html).toContain('&lt;img');
  });
  it('quebra de linha no título não vai para o assunto', () => {
    expect(assuntoDosVencimentos([{ ...luz, titulo: 'Luz\r\nBcc: x' }])).toBe('Luz Bcc: x vence amanhã');
  });
});
