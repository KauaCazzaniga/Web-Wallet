// Testes: useSincronizacaoBancaria
// Domínio: sincronização ao abrir e sob demanda, sem repetição nem bloqueio da tela.

import { StrictMode } from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import api from '../services/api';
import { limparTentativas, useSincronizacaoBancaria } from './useSincronizacaoBancaria';

vi.mock('../services/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));

const conexao = (id) => ({ id, nome: `Banco ${id}`, status: 'ok', ultimaSincronizacao: null, erro: null });
const CONTAS = {
  contas: [{ _id: 'c1', nome: 'Conta', tipo: 'corrente', saldo: 10.5 }], totalDisponivel: 10.5, totalCartoes: 0,
};
const falha = (status) => Object.assign(new Error('falha'), { response: { status } });

let status;
const chamadas = (rota) => api.get.mock.calls.filter(([url]) => url === rota).length;

beforeEach(() => {
  vi.clearAllMocks();
  limparTentativas();
  status = { disponivel: true, configurado: true, precisaSincronizar: false, conexoes: [conexao('a')] };
  api.get.mockImplementation(async (url) => ({ data: url === '/pluggy/status' ? status : CONTAS }));
  api.post.mockResolvedValue({ data: { novos: 1, coleta: 'nao_solicitada', conexao: conexao('a') } });
});

const montar = (opcoes = {}, config) => renderHook((props) => useSincronizacaoBancaria(props), { initialProps: opcoes, ...config });

describe('sincronização ao abrir', () => {
  it('sincroniza sem forçar coleta quando o servidor diz que precisa', async () => {
    status.precisaSincronizar = true;
    const onSincronizado = vi.fn();
    const { result } = montar({ onSincronizado });

    await waitFor(() => expect(result.current.mensagem).toBe('1 transação nova.'));
    expect(api.post).toHaveBeenCalledExactlyOnceWith(
      '/pluggy/conexoes/a/sincronizar', { forcarColeta: false }, expect.objectContaining({ timeout: 120000 }),
    );
    expect(onSincronizado).toHaveBeenCalledOnce();
    expect(chamadas('/contas')).toBe(2);
  });

  it('só carrega os saldos quando os dados estão em dia', async () => {
    const { result } = montar();
    await waitFor(() => expect(result.current.totalDisponivel).toBe(10.5));
    expect(api.post).not.toHaveBeenCalled();
  });

  it('não dispara em dobro no StrictMode', async () => {
    status.precisaSincronizar = true;
    const { result } = montar({}, { wrapper: StrictMode });
    await waitFor(() => expect(result.current.mensagem).not.toBe(''));
    expect(api.post).toHaveBeenCalledOnce();
  });

  it('não repete em laço após erro, nem ao sair e voltar para a tela', async () => {
    status.precisaSincronizar = true;
    api.post.mockRejectedValue(falha(502));
    const { result, unmount } = montar();
    await waitFor(() => expect(result.current.mensagem).toMatch(/Não foi possível sincronizar/));
    unmount();

    const volta = montar();
    await waitFor(() => expect(volta.result.current.totalDisponivel).toBe(10.5));
    expect(api.post).toHaveBeenCalledOnce();
  });
});

describe('sincronizar agora', () => {
  it('força a coleta e avisa que os dados podem demorar', async () => {
    api.post.mockResolvedValue({ data: { novos: 0, coleta: 'solicitada' } });
    const { result } = montar();
    await waitFor(() => expect(result.current.conexoes).toHaveLength(1));

    await act(() => result.current.sincronizarAgora());

    expect(api.post.mock.calls[0][1]).toEqual({ forcarColeta: true });
    expect(result.current.mensagem).toMatch(/alguns minutos/);
  });

  it('percorre uma conexão por vez e segue após a falha de uma delas', async () => {
    status.conexoes = [conexao('a'), conexao('b')];
    let recusar;
    api.post
      .mockImplementationOnce(() => new Promise((_, reject) => { recusar = reject; }))
      .mockResolvedValueOnce({ data: { novos: 2, coleta: 'nao_solicitada' } });
    const { result } = montar();
    await waitFor(() => expect(result.current.conexoes).toHaveLength(2));

    let rodada;
    act(() => { rodada = result.current.sincronizarAgora(); });
    expect(api.post).toHaveBeenCalledOnce();
    expect(result.current.conexaoAtual).toBe('a');

    await act(async () => { recusar(falha(502)); await rodada; });
    expect(api.post).toHaveBeenCalledTimes(2);
    expect(result.current.mensagem).toMatch(/2 transações novas.*não sincronizaram/);
  });

  it('409 é sincronização em andamento, não erro', async () => {
    api.post.mockRejectedValue(falha(409));
    const { result } = montar();
    await waitFor(() => expect(result.current.conexoes).toHaveLength(1));

    await act(() => result.current.sincronizarAgora());

    expect(result.current.mensagem).toMatch(/em andamento/);
    expect(result.current.sincronizando).toBe(false);
  });

  it('ao terminar, recarrega o mês que está na tela, não o de quando começou', async () => {
    let concluir;
    api.post.mockImplementation(() => new Promise((resolve) => { concluir = resolve; }));
    const mesAntigo = vi.fn();
    const mesNovo = vi.fn();
    const { result, rerender } = montar({ onSincronizado: mesAntigo });
    await waitFor(() => expect(result.current.conexoes).toHaveLength(1));

    let rodada;
    act(() => { rodada = result.current.sincronizarAgora(); });
    rerender({ onSincronizado: mesNovo });
    await act(async () => { concluir({ data: { novos: 0 } }); await rodada; });

    expect(mesNovo).toHaveBeenCalledOnce();
    expect(mesAntigo).not.toHaveBeenCalled();
  });
});

describe('acesso (RP-15) e falhas', () => {
  it('sem integração, não busca contas nem sincroniza', async () => {
    status = { disponivel: false, configurado: false, precisaSincronizar: true, conexoes: [] };
    const { result } = montar();
    await waitFor(() => expect(chamadas('/pluggy/status')).toBe(1));
    await act(async () => {});
    expect(result.current.disponivel).toBe(false);
    expect(chamadas('/contas')).toBe(0);
    expect(api.post).not.toHaveBeenCalled();
  });

  it('falha no status só esconde a integração', async () => {
    api.get.mockRejectedValue(falha(500));
    const { result } = montar();
    await waitFor(() => expect(api.get).toHaveBeenCalled());
    await act(async () => {});
    expect(result.current.disponivel).toBe(false);
  });

  it('403 ao sincronizar interrompe a rodada', async () => {
    status.conexoes = [conexao('a'), conexao('b')];
    const { result } = montar();
    await waitFor(() => expect(result.current.conexoes).toHaveLength(2));
    api.post.mockRejectedValue(falha(403));
    status = { disponivel: false, configurado: false, conexoes: [] };

    await act(() => result.current.sincronizarAgora());

    expect(api.post).toHaveBeenCalledOnce();
    expect(result.current.disponivel).toBe(false);
  });
});
