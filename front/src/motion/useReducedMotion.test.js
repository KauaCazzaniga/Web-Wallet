// Testes: useReducedMotion
// Domínio: fundação de movimento — leitura da preferência de acessibilidade do sistema.
// Rodar: vitest run (npm run test em front/)

import { describe, it, expect, afterEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import {
  useReducedMotion,
  prefereMovimentoReduzido,
  CONSULTA_MOVIMENTO_REDUZIDO,
} from './useReducedMotion';

const matchMediaOriginal = window.matchMedia;

/**
 * Instala um matchMedia controlável e devolve o disparador de mudança de preferência,
 * para cobrir o caso "usuário liga a preferência com a tela já aberta".
 */
function instalarMatchMedia(inicial) {
  const ouvintes = new Set();
  let atual = inicial;

  window.matchMedia = (consulta) => ({
    get matches() { return atual && consulta === CONSULTA_MOVIMENTO_REDUZIDO; },
    media: consulta,
    onchange: null,
    addListener: (fn) => ouvintes.add(fn),
    removeListener: (fn) => ouvintes.delete(fn),
    addEventListener: (_evento, fn) => ouvintes.add(fn),
    removeEventListener: (_evento, fn) => ouvintes.delete(fn),
    dispatchEvent: () => false,
  });

  return (novo) => {
    atual = novo;
    ouvintes.forEach((fn) => fn({ matches: novo }));
  };
}

afterEach(() => {
  window.matchMedia = matchMediaOriginal;
});

describe('useReducedMotion — leitura da preferência', () => {
  it('devolve false quando o sistema não pede movimento reduzido', () => {
    instalarMatchMedia(false);
    const { result } = renderHook(() => useReducedMotion());
    expect(result.current).toBe(false);
  });

  it('devolve true quando o sistema pede movimento reduzido', () => {
    instalarMatchMedia(true);
    const { result } = renderHook(() => useReducedMotion());
    expect(result.current).toBe(true);
  });

  it('reage à mudança de preferência com a tela aberta', () => {
    const mudar = instalarMatchMedia(false);
    const { result } = renderHook(() => useReducedMotion());

    act(() => mudar(true));

    expect(result.current).toBe(true);
  });

  it('não quebra em ambiente sem matchMedia', () => {
    window.matchMedia = undefined;
    const { result } = renderHook(() => useReducedMotion());
    expect(result.current).toBe(false);
  });
});

describe('prefereMovimentoReduzido — leitura síncrona', () => {
  it('devolve false quando matchMedia lança', () => {
    window.matchMedia = vi.fn(() => { throw new Error('sem suporte'); });
    expect(prefereMovimentoReduzido()).toBe(false);
  });
});
