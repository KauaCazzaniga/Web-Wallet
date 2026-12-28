// Testes: o e-mail de vencimentos (CV-5): o que diz, em que cor, e o que não deixa passar.
import { describe, it, expect } from 'vitest';
import { assuntoDosVencimentos, emailDeVencimentos } from './emailAvisos.js';
import { coresDoEmail } from './coresDoEmail.js';

const luz = { titulo: 'Luz', valor: 180.5, dia: '2026-03-10', faltam: 1 };
const iptu = { titulo: 'IPTU', valor: null, dia: '2026-03-12', faltam: 3 };
const internet = { titulo: 'Internet', valor: 119.9, dia: '2026-03-13', faltam: 4 };
/** O que a pessoa lê, na ordem, sem as marcas. */
const lido = (html) => html.slice(html.indexOf('<body')).replace(/<[^>]+>/g, '|').replace(/&(#847|zwnj|nbsp);/g, '').replace(/[\s|]*\|[\s|]*/g, '|');
const previa = (html) => lido(html).split('|').find(Boolean);

describe('CV-5: e-mail de vencimentos', () => {
  it('o assunto começa pelo nome da conta e diz quando, sem o valor', () => {
    expect(assuntoDosVencimentos([luz])).toBe('Luz vence amanhã');
    expect(assuntoDosVencimentos([{ ...luz, faltam: 0 }, iptu])).toBe('Luz vence hoje, e mais 1 vencimento');
    expect(assuntoDosVencimentos([iptu, luz, luz])).toBe('IPTU vence em 3 dias, e mais 2 vencimentos');
  });
  it('o que venceu sem ser marcado como pago diz isso, e lembra que pode ser só marcar', () => {
    expect(assuntoDosVencimentos([{ ...luz, faltam: -1 }, iptu])).toBe('Luz venceu ontem, e mais 1 vencimento');
    expect(assuntoDosVencimentos([{ ...luz, faltam: -3 }])).toBe('Luz venceu há 3 dias');
    expect(lido(emailDeVencimentos({ name: 'Ana', itens: [{ ...luz, faltam: -1 }] }))).toMatch(/Luz\|venceu ontem\|.*Se já pagou, é só marcar no calendário\./);
    expect(lido(emailDeVencimentos({ name: 'Ana', itens: [luz] }))).not.toContain('Se já pagou');
  });
  it('o painel traz a folhinha do dia, o nome da conta, quando vence e o valor', () => {
    expect(lido(emailDeVencimentos({ name: 'Ana Souza', itens: [luz] })))
      .toMatch(/\|mar\|10\|terça\|Luz\|vence amanhã\|R\$\s180,50\|Oi, Ana\. Esta conta está no mural da casa/);
  });
  it('os outros vencimentos vêm em lista, cada um com o dia; sem valor, nada no lugar dele', () => {
    const html = emailDeVencimentos({ name: 'Ana', itens: [luz, iptu, internet] });
    expect(lido(html)).toMatch(/Também no mural\|mar\|12\|IPTU\|vence em 3 dias, quinta\|mar\|13\|Internet\|vence em 4 dias, sexta\|R\$\s119,90/);
    expect(html).not.toMatch(/null|undefined|NaN/);
  });
  it('um vencimento só não abre lista', () => {
    expect(lido(emailDeVencimentos({ name: 'Ana', itens: [iptu] }))).not.toContain('Também no mural');
  });
  it('a linha da prévia diz o dia e não leva valor: ela aparece na tela bloqueada', () => {
    const texto = previa(emailDeVencimentos({ name: 'Ana', itens: [luz, internet] }));
    expect(texto).toContain('Terça, 10 de março');
    expect(texto).not.toMatch(/R\$|180|119/);
  });
  it('sem nome na conta, começa direto pela frase', () => {
    expect(lido(emailDeVencimentos({ name: '', itens: [luz] }))).toContain('|Esta conta está no mural');
  });
  it('título e nome não viram HTML', () => {
    const html = emailDeVencimentos({ name: '<b>x</b>', itens: [{ ...luz, titulo: '<img src=x onerror="a">' }, { ...iptu, titulo: '<i>y</i>' }] });
    expect(html).not.toMatch(/<img|<b>|<i>/);
    expect(html).toContain('&lt;img');
  });
  it('quebra de linha no título não vai para o assunto', () => {
    expect(assuntoDosVencimentos([{ ...luz, titulo: 'Luz\r\nBcc: x' }])).toBe('Luz Bcc: x vence amanhã');
  });
});

describe('EC-14: o e-mail segue a cor da casa', () => {
  const coresEm = (html) => new Set(html.match(/#[0-9a-f]{6}\b/gi).map((c) => c.toLowerCase()));

  it.each([null, '#5fb283', '#000000'])('com a casa em %s, só aparecem as cores dela', (cor) => {
    const permitidas = new Set(Object.values(coresDoEmail(cor)));
    const usadas = coresEm(emailDeVencimentos({ name: 'Ana', itens: [luz, iptu], cor }));
    expect([...usadas].filter((c) => !permitidas.has(c))).toEqual([]);
    expect(usadas).toContain(coresDoEmail(cor).acao);
  });
  it('cor inválida não quebra nem entra no e-mail', () => {
    const html = emailDeVencimentos({ name: 'Ana', itens: [luz], cor: '"><script>' });
    expect(html).toBe(emailDeVencimentos({ name: 'Ana', itens: [luz] }));
  });
});
