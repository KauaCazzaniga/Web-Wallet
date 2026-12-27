// Testes: utils/transaction
// Domínio: o dia do calendário de uma data.

import { describe, it, expect } from 'vitest';
import { dataCivil } from './transaction';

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
