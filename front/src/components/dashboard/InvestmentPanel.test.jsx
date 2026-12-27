// Testes: InvestmentPanel
// Domínio: Investment — o capital do Dashboard é a soma dos ativos, e nada mais.

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import InvestmentPanel from './InvestmentPanel';

describe('InvestmentPanel', () => {
  it('mostra como capital só o total dos ativos', () => {
    render(<InvestmentPanel portfolioTotal={5412.8} aporteMesSelecionado={500} podeAportar />);
    expect(screen.getByText('Capital').parentElement).toHaveTextContent(/5\.412,80/);
    expect(screen.getByText('Aporte do mês').parentElement).toHaveTextContent(/500,00/);
    expect(screen.queryByText(/cofrinho/i)).not.toBeInTheDocument();
  });

  it('não permite registrar aporte em mês futuro', async () => {
    const onRegisterAporte = vi.fn();
    const { rerender } = render(<InvestmentPanel podeAportar={false} onRegisterAporte={onRegisterAporte} />);
    expect(screen.getByRole('button', { name: 'Registrar aporte' })).toBeDisabled();
    rerender(<InvestmentPanel podeAportar onRegisterAporte={onRegisterAporte} />);
    await userEvent.click(screen.getByRole('button', { name: 'Registrar aporte' }));
    expect(onRegisterAporte).toHaveBeenCalledOnce();
  });

  it('com falha, avisa e não mostra carteira zerada', async () => {
    const onTentarDeNovo = vi.fn();
    render(<InvestmentPanel portfolioTotal={null} aporteMesSelecionado={null} falhou onTentarDeNovo={onTentarDeNovo} />);
    expect(screen.queryByText(/R\$/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(onTentarDeNovo).toHaveBeenCalledOnce();
  });
});
