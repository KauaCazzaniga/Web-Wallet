// Testes: GerenciarMetas — grava no servidor e diz a verdade sobre o resultado

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FinanceContext } from '../context/FinanceContext';
import api from '../services/api';
import GerenciarMetas from './GerenciarMetas';

vi.mock('../services/api', () => ({ default: { put: vi.fn() } }));

const finance = {
  visibleCats: ['Pet', 'Lazer'], visibleCatIcons: {},
  visibleGastosFix: [{ key: 'aluguel', label: 'Aluguel', icon: '🏠' }],
};
const notify = vi.fn();
const abrir = async (limites) => {
  render(
    <FinanceContext.Provider value={finance}>
      <GerenciarMetas mesSelecionado="2026-05" limites={limites} notify={notify} />
    </FinanceContext.Provider>,
  );
  await userEvent.click(screen.getByRole('button', { name: /gerenciar metas/i }));
};
const trocar = async (rotulo, valor) => {
  await userEvent.clear(screen.getByLabelText(rotulo));
  await userEvent.type(screen.getByLabelText(rotulo), valor);
};

beforeEach(() => { vi.clearAllMocks(); api.put.mockReset().mockResolvedValue({ data: {} }); });

describe('GerenciarMetas', () => {
  it('salva no mês aberto, preservando a meta de gasto fixo que está oculto', async () => {
    await abrir({ Pet: 50, 'gastos_fixos.aluguel': 900, 'gastos_fixos.agua': 80 });
    await trocar('Meta da categoria Pet', '70');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar tudo' }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('Metas atualizadas!'));
    expect(api.put).toHaveBeenCalledWith('/wallet/2026-05/limites', {
      limites: { Pet: 70, 'gastos_fixos.aluguel': 900, 'gastos_fixos.agua': 80 },
    });
  });

  it('falha ao salvar aparece como falha e não perde o que foi digitado', async () => {
    api.put.mockRejectedValue(new Error('rede'));
    await abrir({ Pet: 50 });
    await trocar('Meta da categoria Pet', '70');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar tudo' }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('Não foi possível salvar as metas. Tente de novo.', 'error'));
    expect(notify).not.toHaveBeenCalledWith('Metas atualizadas!');
    expect(screen.getByLabelText('Meta da categoria Pet')).toHaveValue(70);
  });

  it('não abre sem as metas do servidor, para não gravar por cima delas', async () => {
    await abrir(null);
    expect(screen.queryByRole('button', { name: 'Salvar tudo' })).not.toBeInTheDocument();
    expect(notify).toHaveBeenCalledWith(expect.stringMatching(/ainda não foram carregadas/), 'error');
  });
});
