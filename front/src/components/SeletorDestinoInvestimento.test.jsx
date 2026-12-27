// Testes: SeletorDestinoInvestimento
// Domínio: Investment — todo aporte precisa de um destino (RW-1), e o destino é um ativo.

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SeletorDestinoInvestimento from './SeletorDestinoInvestimento';
import { TIPOS_INVESTIMENTO } from '../services/investments';

vi.mock('../services/api', () => ({ default: { get: vi.fn() } }));

const seletor = () => screen.getByLabelText('Destino do investimento');
const montar = () => {
  const onChange = vi.fn();
  render(<SeletorDestinoInvestimento onChange={onChange} />);
  return { user: userEvent.setup(), onChange };
};

describe('SeletorDestinoInvestimento', () => {
  it('oferece os tipos de ativo de imediato e nenhum cofrinho', () => {
    montar();
    expect(seletor()).toBeEnabled();
    const opcoes = screen.getAllByRole('option').map((o) => o.textContent);
    expect(opcoes.slice(1)).toEqual([...TIPOS_INVESTIMENTO]);
    expect(screen.queryByText(/cofrinho/i)).not.toBeInTheDocument();
  });

  it('só emite destino válido depois que o ativo tem nome', async () => {
    const { user, onChange } = montar();
    await user.selectOptions(seletor(), 'CDB');
    expect(onChange).toHaveBeenLastCalledWith(null);

    await user.type(screen.getByLabelText('Nome do ativo'), 'CDB Banco X');
    await user.type(screen.getByLabelText('Taxa do ativo (%)'), '12');
    expect(onChange).toHaveBeenLastCalledWith({
      novoDestino: { destinoTipo: 'ativo', nome: 'CDB Banco X', tipo: 'CDB', taxa: 12 },
    });
  });

  it('trocar o tipo invalida o destino anterior', async () => {
    const { user, onChange } = montar();
    await user.selectOptions(seletor(), 'CDB');
    await user.type(screen.getByLabelText('Nome do ativo'), 'X');
    await user.selectOptions(seletor(), 'FII');
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(screen.getByLabelText('Nome do ativo')).toHaveValue('');
  });

  it('avisa que o valor do ativo não muda enquanto os ativos estão congelados', async () => {
    const { user } = montar();
    await user.selectOptions(seletor(), 'CDB');
    expect(screen.getByText(/o valor do ativo só vai ser atualizado quando/i)).toBeInTheDocument();
  });
});
