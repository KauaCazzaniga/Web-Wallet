// Testes: cache de extratos compartilhado entre as telas

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import api from './api';
import {
  aoLimparExtratos, carregarMeses, esquecerExtratos, limparExtratos, obterExtrato, ultimoExtrato,
} from './extratos';

vi.mock('./api', () => ({ default: { get: vi.fn() } }));

const resposta = (valor) => ({ data: { transacoes: [{ _id: valor, valor }], limites: { Pet: valor } } });

beforeEach(() => {
  esquecerExtratos();
  api.get.mockReset().mockResolvedValue(resposta(1));
  localStorage.setItem('@WebWallet:token', 'eu');
});
afterEach(() => { vi.useRealTimers(); localStorage.clear(); });

describe('extratos', () => {
  it('o mês é buscado uma vez e servido às outras telas', async () => {
    await obterExtrato('2026-05');
    expect((await obterExtrato('2026-05')).limites).toEqual({ Pet: 1 });
    expect(api.get).toHaveBeenCalledTimes(1);
  });

  it('pedidos simultâneos do mesmo mês viram uma requisição', async () => {
    await Promise.all([obterExtrato('2026-05'), obterExtrato('2026-05'), obterExtrato('2026-05', { ignorarCache: true })]);
    expect(api.get).toHaveBeenCalledTimes(1);
  });

  it('vence depois de 5 minutos', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    await obterExtrato('2026-05');
    vi.setSystemTime(Date.now() + 5 * 60 * 1000);
    await obterExtrato('2026-05');
    expect(api.get).toHaveBeenCalledTimes(2);
  });

  it('mutação invalida todos os meses e avisa as telas abertas', async () => {
    const avisar = vi.fn();
    const parar = aoLimparExtratos(avisar);
    await obterExtrato('2026-04');
    await obterExtrato('2026-05');
    limparExtratos();
    expect(avisar).toHaveBeenCalledOnce();
    await obterExtrato('2026-04');
    await obterExtrato('2026-05');
    expect(api.get).toHaveBeenCalledTimes(4);
    parar();
    limparExtratos();
    expect(avisar).toHaveBeenCalledOnce();
  });

  it('resposta pedida antes da mutação não volta para o cache', async () => {
    let responder;
    api.get.mockReturnValueOnce(new Promise((ok) => { responder = ok; }));
    const antiga = obterExtrato('2026-05');
    limparExtratos();
    api.get.mockResolvedValue(resposta(2));
    await obterExtrato('2026-05');
    responder(resposta(1));
    await antiga;
    expect((await obterExtrato('2026-05')).limites).toEqual({ Pet: 2 });
  });

  it('trocar de usuário não mostra o extrato do anterior, nem em falha', async () => {
    await obterExtrato('2026-05');
    localStorage.setItem('@WebWallet:token', 'outra pessoa');
    api.get.mockRejectedValue(new Error('rede'));
    await expect(obterExtrato('2026-05')).rejects.toThrow('rede');
    expect(ultimoExtrato('2026-05')).toBeNull();
  });

  it('falha não vira mês vazio nem fica guardada', async () => {
    api.get.mockRejectedValueOnce(new Error('rede'));
    await expect(obterExtrato('2026-05')).rejects.toThrow('rede');
    expect((await obterExtrato('2026-05')).transacoes).toHaveLength(1);
  });

  it('o mês que falha vem marcado, com o último dado conhecido', async () => {
    await obterExtrato('2026-04');
    limparExtratos();
    api.get.mockImplementation((url) => (url.endsWith('2026-06') ? Promise.resolve(resposta(6)) : Promise.reject(new Error('x'))));
    const [abril, maio, junho] = await carregarMeses(['2026-04', '2026-05', '2026-06']);
    expect(abril).toMatchObject({ falhou: true, extrato: { limites: { Pet: 1 } } });
    expect(maio).toMatchObject({ falhou: true, extrato: null });
    expect(junho).toMatchObject({ falhou: false, extrato: { limites: { Pet: 6 } } });
  });
});
