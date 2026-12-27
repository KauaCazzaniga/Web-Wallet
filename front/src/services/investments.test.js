// Testes: série de aportes por competência
// Domínio: Investment — o aporte sai do ledger; mês ilegível não é mês sem aporte.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from './api';
import { esquecerExtratos } from './extratos';
import { aportarAtivo, obterAportesPorCompetencia } from './investments';

vi.mock('./api', () => ({ default: { get: vi.fn(), patch: vi.fn() } }));

const aporte = (valor) => ({ categoria: 'Investimentos', tipo: 'transferencia', direcao: 'saida', valor });

beforeEach(() => { vi.clearAllMocks(); esquecerExtratos(); });

describe('Série de aportes', () => {
  it('mês com falha vem nulo e marcado, sem derrubar os outros', async () => {
    api.get.mockImplementation(async (url) => {
      if (url.endsWith('2026-07')) throw new Error('rede');
      return { data: { transacoes: [aporte(300)] } };
    });
    expect(await obterAportesPorCompetencia('2026-08', 2)).toEqual([
      { competencia: '2026-07', aporte: null, porPessoa: {}, falhou: true },
      { competencia: '2026-08', aporte: 300, porPessoa: {}, falhou: false },
    ]);
  });

  it('separa o aporte de cada pessoa da casa', async () => {
    api.get.mockResolvedValue({ data: { transacoes: [{ ...aporte(300), usuario_id: 'ana' }, { ...aporte(50), usuario_id: 'bia' }] } });
    expect((await obterAportesPorCompetencia('2026-08', 1))[0]).toMatchObject({ aporte: 350, porPessoa: { ana: 300, bia: 50 } });
  });

  it('usa os meses já carregados e relê depois de um aporte', async () => {
    api.get.mockResolvedValue({ data: { transacoes: [aporte(300)] } });
    api.patch.mockResolvedValue({ data: { investimento: { id: 'a1' } } });
    await obterAportesPorCompetencia('2026-08', 2);
    await obterAportesPorCompetencia('2026-08', 2);
    expect(api.get).toHaveBeenCalledTimes(2);

    await aportarAtivo('a1', 100);
    await obterAportesPorCompetencia('2026-08', 2);
    expect(api.get).toHaveBeenCalledTimes(4);
  });
});
