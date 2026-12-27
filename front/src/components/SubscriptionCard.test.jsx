// Testes: SubscriptionCard
// Domínio: assinatura é acompanhamento; a cobrança real vem do extrato (RP-14).

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SubscriptionCard from './SubscriptionCard';

const assinatura = {
  _id: 's1', nome: 'Netflix', categoria: 'assinaturas.netflix', valor: 39.9,
  billing_cycle: 'mensal', next_charge_date: '2027-01-10', status: 'ativo',
};

describe('SubscriptionCard', () => {
  it('não oferece lançar cobrança', () => {
    render(<SubscriptionCard subscription={assinatura} onEdit={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /lançar/i })).not.toBeInTheDocument();
  });

  it('mostra o dia da próxima cobrança sem recuar um dia pelo fuso', () => {
    render(
      <SubscriptionCard
        subscription={{ ...assinatura, next_charge_date: '2027-01-10T00:00:00.000Z' }}
        onEdit={vi.fn()}
      />,
    );
    expect(screen.getByText(/10\/01\/2027/)).toBeInTheDocument();
  });

  it('pode ser excluída', async () => {
    const onDelete = vi.fn();
    render(<SubscriptionCard subscription={assinatura} onEdit={vi.fn()} onDelete={onDelete} />);
    await userEvent.click(screen.getByRole('button', { name: 'Excluir Netflix' }));
    expect(onDelete).toHaveBeenCalledWith(assinatura);
  });

  it('continua editável', async () => {
    const onEdit = vi.fn();
    render(<SubscriptionCard subscription={assinatura} onEdit={onEdit} />);
    await userEvent.click(screen.getByRole('button', { name: 'Editar Netflix' }));
    expect(onEdit).toHaveBeenCalledWith(assinatura);
  });
});
