// Testes: EditarLancamento
// Domínio: edição de categoria e tipo, incluindo marcar e desmarcar transferência.

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FinanceContext } from '../../context/FinanceContext';
import EditarLancamento from './EditarLancamento';

const finance = { visibleCats: ['Alimentação', 'Lazer', 'Investimentos', 'Outros'], visibleGastosFix: [], customCats: [] };
const compra = {
  _id: 't1', descricao: 'Padaria', tipo: 'despesa', direcao: 'saida', origem: 'pluggy',
  categoria: 'Alimentação', valor: 20, data_hora: '2026-05-10T00:00:00.000Z',
};

function montar(lancamento = compra) {
  const props = { aoSalvar: vi.fn(), aoFechar: vi.fn() };
  render(
    <FinanceContext.Provider value={finance}>
      <EditarLancamento lancamento={lancamento} {...props} />
    </FinanceContext.Provider>,
  );
  return { user: userEvent.setup(), ...props };
}
const salvar = (user) => user.click(screen.getByRole('button', { name: 'Salvar' }));

describe('EditarLancamento', () => {
  it('altera só a categoria', async () => {
    const { user, aoSalvar } = montar();
    await user.selectOptions(screen.getByLabelText('Categoria'), 'Lazer');
    await salvar(user);
    expect(aoSalvar).toHaveBeenCalledWith({ categoria: 'Lazer' });
  });

  it('marca uma despesa como transferência', async () => {
    const { user, aoSalvar } = montar();
    await user.selectOptions(screen.getByLabelText('Tipo'), 'Transferência');
    expect(screen.getByText('Não conta como receita nem despesa.')).toBeInTheDocument();
    await salvar(user);
    expect(aoSalvar).toHaveBeenCalledWith({ tipo: 'transferencia', categoria: 'Transferência' });
  });

  it('desmarca a transferência e volta para despesa', async () => {
    const { user, aoSalvar } = montar({ ...compra, tipo: 'transferencia', categoria: 'Transferência' });
    await user.selectOptions(screen.getByLabelText('Tipo'), 'Despesa');
    await salvar(user);
    expect(aoSalvar).toHaveBeenCalledWith({ tipo: 'despesa', categoria: 'Outros' });
  });

  it('o dinheiro que voltou é marcado como devolução, com a categoria do gasto', async () => {
    const { user, aoSalvar } = montar({ ...compra, tipo: 'receita', direcao: 'entrada', categoria: 'Outros' });
    await user.selectOptions(screen.getByLabelText('Tipo'), 'Devolução de um gasto');
    expect(screen.getByText('Diminui o gasto da categoria, no mês em que o dinheiro voltou.')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Categoria'), 'Lazer');
    await salvar(user);
    expect(aoSalvar).toHaveBeenCalledWith({ tipo: 'despesa', direcao: 'entrada', categoria: 'Lazer' });
  });

  it('salvar sem mudar nada apenas fecha', async () => {
    const { user, aoSalvar, aoFechar } = montar();
    await salvar(user);
    expect(aoSalvar).not.toHaveBeenCalled();
    expect(aoFechar).toHaveBeenCalledOnce();
  });

  it('recusa valor zerado e diz isso junto do campo', async () => {
    const { user, aoSalvar } = montar();
    await user.clear(screen.getByLabelText('Valor (R$)'));
    await salvar(user);
    expect(aoSalvar).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Valor (R$)')).toHaveAccessibleDescription('Digite um valor maior que zero.');
  });

  it('preserva categoria que não está mais entre as opções', () => {
    montar({ ...compra, categoria: 'assinaturas.netflix' });
    expect(screen.getByLabelText('Categoria')).toHaveValue('assinaturas.netflix');
  });
});
