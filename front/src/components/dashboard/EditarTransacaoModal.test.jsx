// Testes: EditarTransacaoModal
// Domínio: edição de categoria e tipo, incluindo marcar e desmarcar transferência.

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FinanceContext } from '../../context/FinanceContext';
import EditarTransacaoModal from './EditarTransacaoModal';

const finance = {
  visibleCats: ['Alimentação', 'Lazer', 'Investimentos', 'Outros'], visibleCatIcons: {},
  visibleGastosFix: [], customCats: [],
};
const compra = {
  _id: 't1', descricao: 'Padaria', tipo: 'despesa', direcao: 'saida', origem: 'pluggy',
  categoria: 'Alimentação', valor: 20, data_hora: '2026-05-10T00:00:00.000Z',
};

function montar(transacao = compra) {
  const props = { onSalvar: vi.fn(), onFechar: vi.fn(), notify: vi.fn() };
  render(
    <FinanceContext.Provider value={finance}>
      <EditarTransacaoModal transacao={transacao} {...props} />
    </FinanceContext.Provider>,
  );
  return { user: userEvent.setup(), ...props };
}
const salvar = (user) => user.click(screen.getByRole('button', { name: 'Salvar' }));

describe('EditarTransacaoModal', () => {
  it('altera só a categoria', async () => {
    const { user, onSalvar } = montar();
    await user.selectOptions(screen.getByLabelText('Categoria'), 'Lazer');
    await salvar(user);
    expect(onSalvar).toHaveBeenCalledWith({ categoria: 'Lazer' });
  });

  it('marca uma despesa como transferência', async () => {
    const { user, onSalvar } = montar();
    await user.selectOptions(screen.getByLabelText('Tipo'), 'Transferência');
    expect(screen.getByText('Não conta como receita nem despesa.')).toBeInTheDocument();
    await salvar(user);
    expect(onSalvar).toHaveBeenCalledWith({ tipo: 'transferencia', categoria: 'Transferência' });
  });

  it('desmarca a transferência e volta para despesa', async () => {
    const { user, onSalvar } = montar({ ...compra, tipo: 'transferencia', categoria: 'Transferência' });
    await user.selectOptions(screen.getByLabelText('Tipo'), 'Despesa');
    await salvar(user);
    expect(onSalvar).toHaveBeenCalledWith({ tipo: 'despesa', categoria: 'Outros' });
  });

  it('salvar sem mudar nada apenas fecha', async () => {
    const { user, onSalvar, onFechar } = montar();
    await salvar(user);
    expect(onSalvar).not.toHaveBeenCalled();
    expect(onFechar).toHaveBeenCalledOnce();
  });

  it('recusa valor zerado', async () => {
    const { user, onSalvar, notify } = montar();
    await user.clear(screen.getByLabelText('Valor (R$)'));
    await salvar(user);
    expect(onSalvar).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalledWith('Informe um valor maior que zero', 'error');
  });

  it('mantém o foco do teclado dentro do diálogo', async () => {
    const { user } = montar();
    screen.getByRole('button', { name: 'Salvar' }).focus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Fechar' })).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Salvar' })).toHaveFocus();
  });

  it('preserva categoria que não está mais entre as opções', () => {
    montar({ ...compra, categoria: 'assinaturas.netflix' });
    expect(screen.getByLabelText('Categoria')).toHaveValue('assinaturas.netflix');
  });
});
