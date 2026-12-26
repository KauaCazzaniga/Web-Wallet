// Testes: InvestmentPanel
// Domínio: Investment — o capital do Dashboard é a soma dos ativos, e nada mais.

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import InvestmentPanel from './InvestmentPanel';

describe('InvestmentPanel', () => {
  it('mostra como capital só o total dos ativos', () => {
    render(<InvestmentPanel portfolioTotal={5412.8} aporteMesSelecionado={500} ehMesAtual />);
    expect(screen.getByText('Capital').parentElement).toHaveTextContent(/5\.412,80/);
    expect(screen.getByText('Aporte do mês').parentElement).toHaveTextContent(/500,00/);
    expect(screen.queryByText(/cofrinho/i)).not.toBeInTheDocument();
  });

  it('só permite registrar aporte no mês atual', async () => {
    const onRegisterAporte = vi.fn();
    const { rerender } = render(<InvestmentPanel ehMesAtual={false} onRegisterAporte={onRegisterAporte} />);
    expect(screen.getByRole('button', { name: 'Registrar aporte' })).toBeDisabled();
    rerender(<InvestmentPanel ehMesAtual onRegisterAporte={onRegisterAporte} />);
    await userEvent.click(screen.getByRole('button', { name: 'Registrar aporte' }));
    expect(onRegisterAporte).toHaveBeenCalledOnce();
  });
});
