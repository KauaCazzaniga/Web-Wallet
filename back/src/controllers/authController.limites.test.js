// Testes: tetos de envio e de tentativas do código de verificação, sobre o banco em memória.
// O convite do espaço confia no e-mail verificado, então o código não pode ser adivinhável.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import User from '../models/User';
import ConviteEspaco from '../models/ConviteEspaco';
import { instalarBanco, semConexao, makeRes } from '../testes/bancoFalso';
import emailService from './authController.testdeps.js';
import { register, resendVerification, verifyEmail, forgotPassword, resetPassword } from './authController.js';

semConexao();
const EMAIL = 'ana@teste.com';
const CONVITE = 'token-de-teste';
const HORA = 3600000;
let banco;
let enviados;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-26T12:00:00Z') });
  banco = instalarBanco([{ Model: User, unico: ['email'] }, { Model: ConviteEspaco }]);
  // Convite em aberto durante todos os testes: aqui a regra é o teto, e não o convite (EC-12).
  banco.semear(ConviteEspaco, {
    convidadoPor: 'a1a1a1a1a1a1a1a1a1a1a1a1', email: EMAIL, tokenHash: crypto.createHash('sha256').update(CONVITE).digest('hex'),
    expiraEm: new Date('2027-12-26'), usadoEm: null, canceladoEm: null,
  });
  enviados = [];
  vi.spyOn(emailService, 'sendVerificationEmail').mockImplementation(async ({ code }) => { enviados.push(code); });
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

const chamar = async (fn, body) => { const res = makeRes(); await fn({ body }, res); return res; };
const cadastrar = () => chamar(register, { name: 'Ana', email: EMAIL, password: 'segredo123', convite: CONVITE });
const reenviar = () => chamar(resendVerification, { email: EMAIL });
const conferir = (code) => chamar(verifyEmail, { email: EMAIL, code });
const conta = () => banco.docs(User)[0];
const errado = () => (enviados.at(-1) === '000000' ? '111111' : '000000');

describe('teto de códigos por conta', () => {
  it('repetir o cadastro e pedir reenvio dividem o mesmo teto de 5 em 24 h', async () => {
    for (let i = 0; i < 6; i += 1) { await cadastrar(); await reenviar(); }
    expect(enviados).toHaveLength(5);
  });

  it('pedidos simultâneos não passam do teto', async () => {
    await cadastrar();
    await Promise.all(Array.from({ length: 20 }, (_, i) => (i % 2 ? cadastrar() : reenviar())));
    expect(enviados).toHaveLength(5);
  });

  it('depois de 24 h a conta volta a receber código', async () => {
    for (let i = 0; i < 7; i += 1) await cadastrar();
    vi.setSystemTime(Date.now() + 24 * HORA + 1);
    await cadastrar();
    expect(enviados).toHaveLength(6);
  });

  it('conta antiga, sem os campos novos, recebe código normalmente', async () => {
    banco.semear(User, { name: 'L', email: EMAIL, password: 'x' });
    await reenviar();
    expect(enviados).toHaveLength(1);
    expect((await conferir(enviados[0]))._status).toBe(200);
  });

  it('teto atingido não muda a resposta do reenvio nem a do cadastro', async () => {
    const normal = (await chamar(resendVerification, { email: 'ninguem@teste.com' }))._body;
    const cadastro = await cadastrar();
    for (let i = 0; i < 6; i += 1) await cadastrar();
    expect((await reenviar())._body).toEqual(normal);
    const noTeto = await cadastrar();
    expect([noTeto._status, noTeto._body]).toEqual([cadastro._status, cadastro._body]);
  });
});

describe('e-mail cadastrado antes por outra pessoa', () => {
  it('vale a senha do cadastro cujo código foi enviado, não a de quem chegou primeiro', async () => {
    await chamar(register, { name: 'Intruso', email: EMAIL, password: 'senha-do-intruso', convite: CONVITE });
    await cadastrar();
    expect((await conferir(enviados[0]))._status).toBe(400); // o código antigo deixou de valer
    expect((await conferir(enviados[1]))._status).toBe(200);
    expect(conta().name).toBe('Ana');
    expect(await bcrypt.compare('segredo123', conta().password)).toBe(true);
    expect(await bcrypt.compare('senha-do-intruso', conta().password)).toBe(false);
  });

  it('conta já verificada não troca de senha por cadastro repetido', async () => {
    await cadastrar();
    await conferir(enviados[0]);
    const antes = conta().password;
    await chamar(register, { name: 'X', email: EMAIL, password: 'outra-senha', convite: CONVITE });
    expect(enviados).toHaveLength(1);
    expect(conta().password).toBe(antes);
  });
});

describe('teto de tentativas por código', () => {
  it('repetir o cadastro no teto não zera as tentativas', async () => {
    for (let i = 0; i < 5; i += 1) await cadastrar();
    for (let i = 0; i < 5; i += 1) await conferir(errado());
    await cadastrar();
    await reenviar();
    expect((await conferir(enviados.at(-1)))._status).toBe(429);
    expect(conta().emailVerified).toBe(false);
  });

  it('palpites simultâneos não passam de 5', async () => {
    await cadastrar();
    const respostas = await Promise.all(Array.from({ length: 30 }, () => conferir(errado())));
    expect(respostas.filter((r) => r._status === 400)).toHaveLength(5);
    expect(respostas.filter((r) => r._status === 429)).toHaveLength(25);
  });

  it('o código certo verifica o e-mail', async () => {
    await cadastrar();
    await conferir(errado());
    expect((await conferir(enviados[0]))._status).toBe(200);
    expect(conta().emailVerified).toBe(true);
  });
});

describe('campos dos tetos', () => {
  // O Mongoose descarta em silêncio o que não está no modelo, e o teto deixaria de existir.
  it.each(['emailVerification', 'resetPassword'])('%s: existem no modelo e não saem nas consultas', (prefixo) => {
    for (const campo of ['Token', 'Expires', 'Attempts', 'Envios', 'JanelaEm']) {
      expect(User.schema.path(`${prefixo}${campo}`)?.options.select).toBe(false);
    }
  });
});

describe('redefinição de senha', () => {
  const pedir = () => chamar(forgotPassword, { email: EMAIL });
  const redefinir = (code, newPassword = 'senha-nova-1') => chamar(resetPassword, { email: EMAIL, code, newPassword });
  beforeEach(() => {
    banco.semear(User, { name: 'Ana', email: EMAIL, password: 'antiga', emailVerified: true });
    vi.spyOn(emailService, 'sendPasswordResetEmail').mockImplementation(async ({ code }) => { enviados.push(code); });
  });

  it('o código certo troca a senha e só vale uma vez', async () => {
    await pedir();
    expect(conta().resetPasswordToken).toMatch(/^[a-f0-9]{64}$/);
    expect((await redefinir(enviados[0]))._status).toBe(200);
    expect(conta().password).not.toBe('antiga');
    expect((await redefinir(enviados[0]))._status).toBe(400);
  });

  it('depois de 5 erros nem o código certo vale', async () => {
    await pedir();
    for (let i = 0; i < 5; i += 1) expect((await redefinir(errado()))._status).toBe(400);
    expect((await redefinir(enviados[0]))._status).toBe(429);
    expect(conta().password).toBe('antiga');
  });

  it('palpites simultâneos não passam de 5 tentativas', async () => {
    await pedir();
    const status = (await Promise.all(Array.from({ length: 20 }, () => redefinir(errado())))).map((r) => r._status);
    expect(status.filter((s) => s === 400)).toHaveLength(5);
    expect(status.filter((s) => s === 429)).toHaveLength(15);
  });

  it('são no máximo 10 códigos em 24 h, com a mesma resposta, e depois volta', async () => {
    const normal = (await pedir())._body;
    for (let i = 0; i < 12; i += 1) expect((await pedir())._body).toEqual(normal);
    expect(enviados).toHaveLength(10);
    vi.setSystemTime(Date.now() + 24 * HORA + 1);
    await pedir();
    expect(enviados).toHaveLength(11);
  });
});
