// Testes: useTransactions — o que a tela vê quando o extrato carrega, falha ou muda de mês

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import api from '../services/api';
import { esquecerExtratos, limparExtratos } from '../services/extratos';
import { useTransactions } from './useTransactions';

vi.mock('../services/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

const extrato = (...ids) => ({ data: { transacoes: ids.map((_id) => ({ _id, data_hora: '2026-05-10', valor: 1 })), limites: { Pet: 5 } } });
const ids = (result) => result.current.transacoesMes.map((t) => t._id);
const notify = vi.fn();
const onMesesChanged = vi.fn();
const montar = (mes = '2026-05') => renderHook(
  (props) => useTransactions(props.mes, { notify, onMesesChanged }), { initialProps: { mes } },
);

beforeEach(() => {
  vi.clearAllMocks();
  esquecerExtratos();
  api.get.mockReset().mockResolvedValue(extrato('a', 'b'));
  api.post.mockReset().mockResolvedValue({ data: {} });
  api.delete.mockReset().mockResolvedValue({ data: {} });
});

describe('useTransactions', () => {
  it('traz transações e limites do mês com uma requisição', async () => {
    const { result } = montar();
    await waitFor(() => expect(result.current.temDados).toBe(true));
    expect(result.current.limites).toEqual({ Pet: 5 });
    expect(api.get).toHaveBeenCalledTimes(1);
  });

  it('falha na primeira carga é erro, não mês vazio', async () => {
    api.get.mockRejectedValue(new Error('rede'));
    const { result } = montar();
    await waitFor(() => expect(result.current.erro).toBe(true));
    expect(result.current).toMatchObject({ temDados: false, limites: null, initialLoading: false });
    api.get.mockResolvedValue(extrato('a'));
    await act(() => result.current.fetchMesSelecionado());
    expect(result.current).toMatchObject({ erro: false, temDados: true });
  });

  it('falha ao atualizar mantém o último dado e sinaliza', async () => {
    const { result } = montar();
    await waitFor(() => expect(result.current.temDados).toBe(true));
    api.get.mockRejectedValue(new Error('rede'));
    act(() => limparExtratos());
    await waitFor(() => expect(result.current.erro).toBe(true));
    expect(ids(result)).toEqual(['a', 'b']);
  });

  it('nunca mostra os números de um mês sob o nome de outro', async () => {
    const { result, rerender } = montar();
    await waitFor(() => expect(result.current.temDados).toBe(true));
    api.get.mockRejectedValue(new Error('rede'));
    rerender({ mes: '2026-04' });
    expect(result.current.temDados).toBe(false);
    await waitFor(() => expect(result.current.erro).toBe(true));
    expect(ids(result)).toEqual([]);
  });

  it('lança no mês da data escolhida e recarrega com uma requisição só', async () => {
    const { result } = montar();
    await waitFor(() => expect(result.current.temDados).toBe(true));
    await act(() => result.current.addTransaction({ tipo: 'despesa', categoria: 'Pet', descricao: ' Ração ', valor: '9', data: '2026-03-02' }));
    expect(api.post).toHaveBeenCalledWith('/wallet/transacao', {
      tipo: 'despesa', categoria: 'Pet', descricao: 'Ração', valor: 9, competencia: '2026-03', data_hora: '2026-03-02',
    });
    expect(notify).toHaveBeenCalledWith('Transação registrada em Março de 2026.');
    expect(api.get).toHaveBeenCalledTimes(2);
  });

  it('excluída some da lista, e volta se o servidor recusar', async () => {
    const { result } = montar();
    await waitFor(() => expect(result.current.temDados).toBe(true));
    act(() => result.current.requestDelete({ _id: 'a' }));
    api.get.mockResolvedValue(extrato('b'));
    await act(() => result.current.confirmDelete());
    expect(ids(result)).toEqual(['b']);

    api.delete.mockRejectedValue({ response: { data: { erro: 'Saldo negativo.' } } });
    act(() => result.current.requestDelete({ _id: 'b' }));
    await act(() => result.current.confirmDelete());
    expect(ids(result)).toEqual(['b']);
    expect(notify).toHaveBeenLastCalledWith('Saldo negativo.', 'error');
  });
});
