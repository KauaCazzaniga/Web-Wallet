import { beforeEach, describe, expect, it } from 'vitest';
import { destinoAposEntrar, esquecerConvite, linkDoConvite, receberConvite } from './convite';

const TOKEN = 'aB3-_'.repeat(8);
beforeEach(() => sessionStorage.clear());

describe('token do convite', () => {
  it('vai no fragmento, que não chega ao servidor nem ao log dele', () => {
    const url = new URL(linkDoConvite(TOKEN, 'https://exemplo.com'));
    expect(url.hash).toBe(`#${TOKEN}`);
    expect(url.pathname + url.search).toBe('/convite');
  });

  it('é guardado só nesta aba e some depois de usado', () => {
    expect(receberConvite(`#${TOKEN}`)).toBe(TOKEN);
    expect(receberConvite('')).toBe(TOKEN);
    expect(localStorage.getItem('@WebWallet:convite')).toBeNull();
    esquecerConvite();
    expect(receberConvite('')).toBeNull();
  });

  it('ignora fragmento que não é um token', () => {
    expect(receberConvite('#<script>')).toBeNull();
    expect(receberConvite('#conteudo')).toBeNull();
  });
});

describe('depois de entrar', () => {
  it('volta ao convite, senão à tela pedida, senão ao Mês', () => {
    expect(destinoAposEntrar(null)).toBe('/mes');
    expect(destinoAposEntrar({ de: '/casa' })).toBe('/casa');
    receberConvite(TOKEN);
    expect(destinoAposEntrar({ de: '/casa' })).toBe('/convite');
  });
  it('nunca leva para fora do app', () => {
    expect(destinoAposEntrar({ de: '//outro.com' })).toBe('/mes');
    expect(destinoAposEntrar({ de: 'https://outro.com' })).toBe('/mes');
  });
});
