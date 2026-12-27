// Testes: DashboardHeader
// Domínio: Lancamento — mês futuro é consulta de parcelas; mês passado aceita lançamento.

import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import DashboardHeader from './DashboardHeader';

const montar = (mesSelecionado) => render(
  <DashboardHeader
    mesSelecionado={mesSelecionado} mesAtual="2026-08" isDark
    mesesEfetivos={['2026-10', '2026-09', '2026-08', '2026-07']}
    onMesChange={vi.fn()} onImportFile={vi.fn()} onError={vi.fn()} onAddTransaction={vi.fn()} onMenuToggle={vi.fn()}
  />,
);

describe('Seleção de mês', () => {
  it('separa os meses futuros como parcelas a vencer', () => {
    montar('2026-08');
    const futuros = within(screen.getByRole('group', { name: 'Parcelas a vencer' })).getAllByRole('option');
    expect(futuros.map((o) => o.value)).toEqual(['2026-09', '2026-10']);
  });

  it('permite lançar em mês passado', () => {
    montar('2026-07');
    expect(screen.getByRole('button', { name: /Nova Transação/ })).toBeEnabled();
    expect(screen.getByRole('button', { name: /Importar Extrato/ })).toBeEnabled();
  });

  it('mês futuro não aceita lançamento', () => {
    montar('2026-09');
    expect(screen.getByRole('button', { name: /Nova Transação/ })).toBeDisabled();
    expect(screen.getByText('A vencer')).toBeInTheDocument();
  });
});
