// Testes: utils/transaction
// Domínio: normalização de transações para Relatórios e exportação.

import { describe, it, expect } from 'vitest';
import { dataCivil, normalizeTransaction } from './transaction';

describe('normalizeTransaction', () => {
  it('preserva transferência em vez de convertê-la em despesa', () => {
    expect(normalizeTransaction({ tipo: 'transferencia', direcao: 'entrada', valor: 10 }))
      .toMatchObject({ tipo: 'transferencia', direcao: 'entrada' });
  });

  it('preserva a competência, que decide o mês da parcela', () => {
    expect(normalizeTransaction({ tipo: 'despesa', data: '2026-01-31', competencia: '2026-02' }).competencia).toBe('2026-02');
  });
});

describe('dataCivil — dia do calendário', () => {
  it('data sem hora mantém o dia em qualquer fuso', () => {
    expect(dataCivil('2026-05-01T00:00:00.000Z')).toBe('2026-05-01');
    expect(dataCivil('2026-05-01')).toBe('2026-05-01');
  });

  it('lançamento com hora usa o dia local de quem está vendo', () => {
    const local = new Date(2026, 4, 1, 22, 30);
    expect(dataCivil(local.toISOString())).toBe('2026-05-01');
  });

  it('data ausente ou inválida devolve null', () => {
    expect(dataCivil(null)).toBeNull();
    expect(dataCivil('ontem')).toBeNull();
  });
});
