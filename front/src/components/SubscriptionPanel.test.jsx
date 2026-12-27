// Testes: SubscriptionPanel
// Domínio: Subscription — excluir pede confirmação e só tira da lista o que o servidor removeu.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { deleteSubscription, getSubscriptions } from '../services/subscriptionService';
import SubscriptionPanel from './SubscriptionPanel';

vi.mock('../services/subscriptionService', () => ({
  getSubscriptions: vi.fn(), deleteSubscription: vi.fn(), createSubscription: vi.fn(), updateSubscription: vi.fn(),
}));

const netflix = {
  _id: 's1', nome: 'Netflix', categoria: 'assinaturas.netflix', valor: 39.9,
  billing_cycle: 'mensal', next_charge_date: '2027-01-10', status: 'ativo',
};
const notify = vi.fn();

async function pedirExclusao() {
  const user = userEvent.setup();
  render(<SubscriptionPanel notify={notify} />);
  await user.click(await screen.findByRole('button', { name: 'Excluir Netflix' }));
  await screen.findByRole('dialog');
  return user;
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.setItem('webwallet_assinaturas_aberto', 'true');
  getSubscriptions.mockResolvedValue([netflix]);
});

describe('Excluir assinatura', () => {
  it('só exclui depois da confirmação', async () => {
    deleteSubscription.mockResolvedValue({});
    const user = await pedirExclusao();
    expect(deleteSubscription).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Excluir' }));
    await waitFor(() => expect(deleteSubscription).toHaveBeenCalledWith('s1'));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Excluir Netflix' })).not.toBeInTheDocument());
    expect(notify).toHaveBeenCalledWith('Assinatura excluída.', 'success');
  });

  it('cancelar mantém a assinatura', async () => {
    const user = await pedirExclusao();
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(deleteSubscription).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Excluir Netflix' })).toBeInTheDocument();
  });

  it('falha do servidor aparece como falha e a assinatura continua na lista', async () => {
    deleteSubscription.mockRejectedValue(new Error('rede'));
    const user = await pedirExclusao();
    await user.click(screen.getByRole('button', { name: 'Excluir' }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith(expect.stringMatching(/Não foi possível excluir/), 'error'));
    expect(screen.getByRole('button', { name: 'Excluir Netflix' })).toBeInTheDocument();
  });
});
