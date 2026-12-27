// Testes: categorias personalizadas no contexto — vêm do servidor, e as locais sobem uma vez

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import api from '../services/api';
import { FinanceProvider, useFinance } from './FinanceContext';

vi.mock('../services/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

const CHAVE = 'webwallet_custom_cats:u1';
const local = (label) => ({ key: `custom_${label}`, label, icon: '✈️', isDefault: false });
let servidor;
const recusar = (status, erro = 'x') => Promise.reject({ response: { status, data: { erro } } });

const montar = (userKey = 'u1') => renderHook(() => useFinance(), {
  wrapper: ({ children }) => <FinanceProvider userKey={userKey}>{children}</FinanceProvider>,
});
const nomes = (result) => result.current.customCats.map((c) => c.label);

beforeEach(() => {
  localStorage.clear();
  servidor = [{ _id: '1', nome: 'Presentes', icone: '🎁' }];
  api.get.mockReset().mockImplementation(async () => ({ data: { categorias: [...servidor] } }));
  api.post.mockReset().mockImplementation(async (_, { nome, icone }) => {
    const categoria = { _id: String(servidor.length + 1), nome, icone };
    servidor.push(categoria);
    return { data: { categoria } };
  });
  api.patch.mockReset();
  api.delete.mockReset().mockResolvedValue({ data: {} });
});

describe('categorias personalizadas', () => {
  it('sobem do navegador para o servidor uma vez', async () => {
    localStorage.setItem(CHAVE, JSON.stringify([local('Viagem')]));
    const { result } = montar();
    await waitFor(() => expect(nomes(result)).toEqual(['Presentes', 'Viagem']));
    expect(localStorage.getItem(CHAVE)).toBeNull();
    expect(result.current.visibleCats).toContain('Viagem');
  });

  it('a que virou categoria do app não fica pendente e a padrão deixa de estar oculta', async () => {
    localStorage.setItem(CHAVE, JSON.stringify([local('Pet')]));
    localStorage.setItem('webwallet_hidden_cats:u1', JSON.stringify(['Pet', 'Lazer']));
    api.post.mockImplementation(() => recusar(409));
    const { result } = montar();
    await waitFor(() => expect(result.current.hiddenCatLabels).toEqual(['Lazer']));
    expect(localStorage.getItem(CHAVE)).toBeNull();
    expect(result.current.visibleCats).toContain('Pet');
  });

  it('em falha continuam visíveis e guardadas, com o aviso ligado', async () => {
    localStorage.setItem(CHAVE, JSON.stringify([local('Viagem')]));
    api.post.mockRejectedValue(new Error('rede'));
    api.get.mockRejectedValue(new Error('rede'));
    const { result } = montar();
    await waitFor(() => expect(result.current.categoriasFalharam).toBe(true));
    expect(nomes(result)).toEqual(['Viagem']);
    expect(JSON.parse(localStorage.getItem(CHAVE))).toHaveLength(1);
  });

  it('a lista só muda depois de o servidor confirmar', async () => {
    const { result } = montar();
    await waitFor(() => expect(nomes(result)).toEqual(['Presentes']));
    api.patch.mockImplementation(() => recusar(409));
    await act(() => expect(result.current.renomearCategoria('1', 'Lazer')).rejects.toBeTruthy());
    expect(nomes(result)).toEqual(['Presentes']);
    api.patch.mockResolvedValue({ data: { categoria: { _id: '1', nome: 'Mimos', icone: '🎁' } } });
    await act(() => result.current.renomearCategoria('1', 'Mimos'));
    expect(nomes(result)).toEqual(['Mimos']);
    await act(() => result.current.removerCategoria('1'));
    expect(nomes(result)).toEqual([]);
  });

  it('sem ninguém logado não chama a API', async () => {
    montar('anon');
    await act(async () => {});
    expect(api.get).not.toHaveBeenCalled();
  });
});
