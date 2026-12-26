// Testes: cofre dos segredos bancários (EC-7)

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { cifrar, decifrar, estaPronto } from './cofre';

const usar = (byte) => { process.env.PLUGGY_CRIPTO_CHAVE = Buffer.alloc(32, byte).toString('base64'); };
beforeEach(() => usar(1));
afterEach(() => { delete process.env.PLUGGY_CRIPTO_CHAVE; });

describe('cofre', () => {
  it('devolve o original e nunca repete o texto cifrado', () => {
    const [a, b] = [cifrar('segredo', 'ana'), cifrar('segredo', 'ana')];
    expect(a).not.toBe(b);
    expect(a).not.toContain('segredo');
    expect(decifrar(a, 'ana')).toBe('segredo');
  });

  it('texto copiado para outra pessoa, adulterado ou de outra chave não abre', () => {
    const c = cifrar('segredo', 'ana');
    expect(() => decifrar(c, 'bia')).toThrow();
    const partes = c.split('.');
    partes[3] = `${partes[3][0] === 'A' ? 'B' : 'A'}${partes[3].slice(1)}`;
    expect(() => decifrar(partes.join('.'), 'ana')).toThrow();
    expect(() => decifrar([...c.split('.').slice(0, 2), 'AAAA', c.split('.')[3]].join('.'), 'ana')).toThrow();
    usar(2);
    expect(() => decifrar(c, 'ana')).toThrow();
  });

  it.each([undefined, '', 'senha', 'z'.repeat(64)])('chave %s não serve', (chave) => {
    if (chave === undefined) delete process.env.PLUGGY_CRIPTO_CHAVE; else process.env.PLUGGY_CRIPTO_CHAVE = chave;
    expect(estaPronto()).toBe(false);
    expect(() => cifrar('x', 'ana')).toThrow(/PLUGGY_CRIPTO_CHAVE/);
  });

  it('aceita a chave em hexadecimal', () => {
    process.env.PLUGGY_CRIPTO_CHAVE = 'ab'.repeat(32);
    expect(decifrar(cifrar('x', 'ana'), 'ana')).toBe('x');
  });
});
