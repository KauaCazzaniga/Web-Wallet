// Testes: os e-mails com código (cadastro e troca de senha) e o que vale para todo e-mail do app.
import { describe, it, expect } from 'vitest';
import { verificationEmail, passwordResetEmail } from './emailTemplates.js';
import { emailDeVencimentos } from './emailAvisos.js';
import { comNome } from './emailService.js';

const cadastro = (extra = {}) => verificationEmail({ name: 'Ana Souza', code: '284913', ...extra });
const senha = (extra = {}) => passwordResetEmail({ name: 'Bia', code: '284913', ...extra });

describe('e-mails com código', () => {
  it('o código aparece em dois grupos no corpo e inteiro na prévia', () => {
    [cadastro(), senha()].forEach((html) => {
      expect(html).toContain('284 913');
      expect(html).toContain('O seu código é 284913');
    });
  });
  it('chama a pessoa pelo primeiro nome', () => {
    expect(cadastro()).toContain('Oi, Ana. ');
    expect(senha()).toContain('Oi, Bia. ');
  });
  it('cada um diz o próprio prazo: 24 horas no cadastro, 15 minutos na senha', () => {
    expect(cadastro()).toContain('vale por 24 horas');
    expect(cadastro()).not.toContain('15 minutos');
    expect(senha()).toContain('vale por 15 minutos');
    expect(senha()).not.toContain('24 horas');
  });
  it('diz o que fazer se não foi a pessoa que pediu', () => {
    expect(cadastro()).toContain('Se não foi você, ignore este e-mail.');
    expect(senha()).toContain('A sua senha continua a mesma.');
  });
  it('o nome não vira HTML', () => {
    [cadastro({ name: '<img/src=x>' }), senha({ name: '<img/src=x>' })].forEach((html) => {
      expect(html).not.toContain('<img');
      expect(html).toContain('&lt;img');
    });
  });
});

describe('todo e-mail do app', () => {
  const todos = [
    ['cadastro', cadastro()], ['senha', senha()],
    ['vencimentos', emailDeVencimentos({ name: 'Ana', itens: [{ titulo: 'Luz', valor: 10, dia: '2026-03-10', faltam: 1 }] })],
  ];
  it.each(todos)('%s: não depende de <style>, SVG nem imagem, que o leitor pode tirar', (_nome, html) => {
    expect(html).not.toMatch(/<svg|<img/i);
    const corpo = html.slice(html.indexOf('<body'));
    expect(corpo).not.toMatch(/<style|class=|var\(--/i);
  });
  it.each(todos)('%s: a mistura tem uma cor lisa por baixo, para quem não mostra degradê', (_nome, html) => {
    expect(html).toMatch(/bgcolor="#f0edf2"[^>]*linear-gradient/);
  });
  it('o remetente leva o nome do app, e quem já tem nome fica como está', () => {
    expect(comNome('noreply@exemplo.com')).toBe('Waltrix <noreply@exemplo.com>');
    expect(comNome('Casa <oi@exemplo.com>')).toBe('Casa <oi@exemplo.com>');
  });
});
