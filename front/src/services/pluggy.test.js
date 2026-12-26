// Testes: services/pluggy — contrato com a API

import { describe, it, expect, vi } from 'vitest';
import api from './api';
import { listarContas, obterStatusPluggy, sincronizarConexao } from './pluggy';

vi.mock('./api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));

describe('services/pluggy', () => {
  it('lê status e contas nas rotas do contrato', async () => {
    api.get.mockResolvedValueOnce({ data: { disponivel: false } }).mockResolvedValueOnce({ data: { contas: [] } });
    await expect(obterStatusPluggy()).resolves.toEqual({ disponivel: false });
    await expect(listarContas()).resolves.toEqual({ contas: [] });
    expect(api.get.mock.calls.map(([url]) => url)).toEqual(['/pluggy/status', '/contas']);
  });

  it('por padrão não força a coleta no banco', async () => {
    api.post.mockResolvedValue({ data: {} });
    await sincronizarConexao('x1');
    expect(api.post.mock.calls[0].slice(0, 2)).toEqual(['/pluggy/conexoes/x1/sincronizar', { forcarColeta: false }]);
  });
});
