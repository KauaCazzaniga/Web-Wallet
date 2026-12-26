import { afterEach, describe, expect, it, vi } from 'vitest';
import { useContext } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AuthContext, AuthProvider } from '../contexts/AuthContext';
import { REGRAS_DE_CACHE } from './regrasDeCache';
import { limparCachesDeDados } from './limparCaches';

const instalarCaches = (nomes) => {
  const guardados = new Set(nomes);
  vi.stubGlobal('caches', {
    keys: vi.fn(async () => [...guardados]),
    delete: vi.fn(async (nome) => guardados.delete(nome)),
  });
  return guardados;
};

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('PWA — dados de um usuário não ficam para outro', () => {
  it.each([
    '/api/auth/me', '/api/wallet/extrato/2026-12', '/api/wallet/meses', '/api/investments',
    '/api/subscriptions', '/api/contas', '/api/pluggy/status', '/api/ai/gemini',
  ])('nunca guarda a resposta de %s', (caminho) => {
    const url = `https://app.exemplo${caminho}`;
    const regra = REGRAS_DE_CACHE.find(({ urlPattern }) => urlPattern.test(url));
    expect(regra.handler).toBe('NetworkOnly');
  });

  it('apaga o cache financeiro deixado por versões antigas e preserva os arquivos do app', async () => {
    const guardados = instalarCaches(['workbox-precache-v2-https://app.exemplo/', 'pdfjs-cdn', 'api-wallet']);
    await limparCachesDeDados();
    expect([...guardados]).toEqual(['workbox-precache-v2-https://app.exemplo/', 'pdfjs-cdn']);
  });

  it('não quebra o app quando o navegador bloqueia o acesso ao cache', async () => {
    vi.spyOn(console, 'error').mockImplementationOnce(() => {});
    vi.stubGlobal('caches', { keys: () => Promise.reject(new Error('bloqueado')) });
    await expect(limparCachesDeDados()).resolves.toBeUndefined();
  });

  it('sair da conta limpa o cache de dados', async () => {
    const guardados = instalarCaches(['api-wallet']);
    const Sair = () => <button type="button" onClick={useContext(AuthContext).logout}>Sair</button>;
    render(<AuthProvider><Sair /></AuthProvider>);
    await userEvent.click(screen.getByRole('button', { name: 'Sair' }));
    await vi.waitFor(() => expect(guardados.size).toBe(0));
  });
});
