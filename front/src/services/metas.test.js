// Testes: metas de gasto — o servidor é a única fonte, e as antigas do navegador não se perdem

import { describe, it, expect, vi, beforeEach } from 'vitest';
import api from './api';
import { combinarLimites, enviarMetasLocais, salvarLimites } from './metas';

vi.mock('./api', () => ({ default: { get: vi.fn(), put: vi.fn() } }));

beforeEach(() => {
  localStorage.clear();
  api.put.mockReset().mockResolvedValue({ data: {} });
});

describe('salvar metas', () => {
  it('preserva o que a tela não mostra e remove o que foi zerado', () => {
    expect(combinarLimites({ Pet: 10, 'gastos_fixos.antigo': 5, Lazer: 20, Investimentos: 9 }, { Pet: '30', Lazer: null }))
      .toEqual({ Pet: 30, 'gastos_fixos.antigo': 5 });
  });

  it('falha ao salvar chega a quem chamou', async () => {
    api.put.mockRejectedValue(new Error('rede'));
    await expect(salvarLimites('2026-05', { Pet: 1 })).rejects.toThrow('rede');
  });
});

describe('metas que só existiam no navegador', () => {
  const guardar = () => {
    localStorage.setItem('webwallet_metas:u1', JSON.stringify({ Pet: 50, Lazer: 0, Investimentos: 100 }));
    localStorage.setItem('webwallet_gastos_fixos_metas:u1', JSON.stringify({ aluguel: 900 }));
  };
  const guardadas = () => Object.keys(localStorage);

  it('são enviadas uma vez, sem sobrescrever, e só então apagadas', async () => {
    guardar();
    await enviarMetasLocais('u1', '2026-05');
    expect(api.put).toHaveBeenCalledWith('/wallet/2026-05/limites', {
      limites: { Pet: 50, 'gastos_fixos.aluguel': 900 }, somenteNovos: true,
    });
    expect(guardadas()).toEqual([]);
    await enviarMetasLocais('u1', '2026-05');
    expect(api.put).toHaveBeenCalledTimes(1);
  });

  it('continuam guardadas se o envio falhar', async () => {
    guardar();
    api.put.mockRejectedValue(new Error('rede'));
    await expect(enviarMetasLocais('u1', '2026-05')).rejects.toThrow();
    expect(guardadas()).toHaveLength(2);
  });

  it('as de outra pessoa não são tocadas', async () => {
    guardar();
    await enviarMetasLocais('u2', '2026-05');
    expect(api.put).not.toHaveBeenCalled();
    expect(guardadas()).toHaveLength(2);
  });
});
