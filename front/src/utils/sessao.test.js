// Testes: sessao — entrada vencida é percebida, e a recusa de uma entrada antiga não derruba a nova

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { aoPerderSessao, guardarSessao, lerSessao, sessaoRecusada, tokenVencido } from './sessao';

const AGORA = Date.UTC(2026, 11, 28);
const token = (exp) => `x.${btoa(JSON.stringify({ exp }))}.x`;

beforeEach(() => localStorage.clear());

describe('prazo da entrada', () => {
  it('vence no instante marcado no token', () => {
    expect(tokenVencido(token(AGORA / 1000), AGORA)).toBe(true);
    expect(tokenVencido(token(AGORA / 1000 + 1), AGORA)).toBe(false);
  });

  it('token que não dá para ler não é dado como vencido: quem decide é o servidor', () => {
    expect(tokenVencido('jwt', AGORA)).toBe(false);
    expect(tokenVencido(null, AGORA)).toBe(false);
  });

  it('separa quem nunca entrou de quem entrou e venceu', () => {
    expect(lerSessao()).toEqual({ user: null, vencida: false });
    guardarSessao(token(1), { _id: 'ana' });
    expect(lerSessao()).toEqual({ user: null, vencida: true });
    guardarSessao(token(Date.now()), { _id: 'ana' });
    expect(lerSessao()).toEqual({ user: { _id: 'ana' }, vencida: false });
  });

  it('dado estragado no aparelho vale como quem não entrou, sem quebrar o app', () => {
    localStorage.setItem('@WebWallet:token', 'jwt');
    localStorage.setItem('@WebWallet:user', '{');
    expect(lerSessao()).toEqual({ user: null, vencida: false });
  });
});

describe('recusa do servidor', () => {
  it('avisa só quando a recusada é a entrada atual', () => {
    const avisar = vi.fn();
    const parar = aoPerderSessao(avisar);
    guardarSessao('novo', { _id: 'ana' });
    sessaoRecusada('antigo');
    expect(avisar).not.toHaveBeenCalled();
    sessaoRecusada('novo');
    expect(avisar).toHaveBeenCalledTimes(1);
    parar();
    sessaoRecusada('novo');
    expect(avisar).toHaveBeenCalledTimes(1);
  });

  it('outra aba saiu da conta: o pedido sem token também encerra esta', () => {
    const avisar = vi.fn();
    const parar = aoPerderSessao(avisar);
    sessaoRecusada('');
    expect(avisar).toHaveBeenCalledTimes(1);
    parar();
  });
});
