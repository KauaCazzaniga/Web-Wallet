// Testes: RevisarExtrato
// Domínio: importar só o que foi conferido; aporte exige destino (RW-1).

import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FinanceContext } from '../../context/FinanceContext';
import RevisarExtrato from './RevisarExtrato';

vi.mock('../../services/api', () => ({ default: { get: vi.fn() } }));

const finance = { visibleCats: [], visibleGastosFix: [], customCats: [{ key: 'personalizada.pet', label: 'Bichos', icon: '🐶' }] };
const aporte = {
  idLocal: 'L1', data: '2026-06-01', descricao: 'Aporte CDB', valor: 500, tipo: 'despesa', categoria: 'Investimentos', incluir: true,
};
const mercado = { ...aporte, idLocal: 'L2', descricao: 'Mercado', categoria: 'Alimentação' };

function montar(transacoes, props = {}) {
  const aoConfirmar = vi.fn();
  const Cena = () => {
    const [extrato, setExtrato] = useState({ banco: 'Banco Exemplo', transacoes });
    return (
      <FinanceContext.Provider value={finance}>
        <RevisarExtrato
          extrato={extrato} aoConfirmar={aoConfirmar} aoFechar={vi.fn()} {...props}
          aoMudarLinha={(id, mudanca) => setExtrato((e) => ({ ...e, transacoes: e.transacoes.map((t) => (t.idLocal === id ? { ...t, ...mudanca } : t)) }))}
        />
      </FinanceContext.Provider>
    );
  };
  render(<Cena />);
  return { user: userEvent.setup(), aoConfirmar };
}
const importar = () => screen.getByRole('button', { name: /^Importar/ });

describe('RevisarExtrato', () => {
  it('aporte sem destino bloqueia; com destino, vai junto', async () => {
    const { user, aoConfirmar } = montar([aporte]);
    expect(importar()).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Escolha o destino de cada investimento marcado.');

    await user.selectOptions(screen.getByLabelText('Destino do investimento'), 'CDB');
    await user.type(screen.getByLabelText('Nome do ativo'), 'CDB X');
    await user.click(importar());
    expect(aoConfirmar).toHaveBeenCalledWith({ L1: { novoDestino: { destinoTipo: 'ativo', nome: 'CDB X', tipo: 'CDB', taxa: 0 } } });
  });

  it('trocar a categoria descarta o destino escolhido antes', async () => {
    const { user } = montar([aporte]);
    await user.selectOptions(screen.getByLabelText('Destino do investimento'), 'CDB');
    await user.type(screen.getByLabelText('Nome do ativo'), 'X');
    await user.selectOptions(screen.getByLabelText('Categoria de Aporte CDB'), 'Outros');
    expect(importar()).toBeEnabled();
    await user.selectOptions(screen.getByLabelText('Categoria de Aporte CDB'), 'Investimentos');
    expect(importar()).toBeDisabled();
  });

  it('categoria aprendida é indicada, e deixa de ser ao ser trocada', async () => {
    const { user } = montar([{ ...mercado, categoria: 'Saúde', aprendida: true }]);
    expect(screen.getByText(/Categoria aprendida/)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Categoria de Mercado'), 'Alimentação');
    expect(screen.queryByText(/Categoria aprendida/)).not.toBeInTheDocument();
  });

  it('o que parece repetido vem desmarcado e pode ser incluído', async () => {
    const { user } = montar([mercado, { ...mercado, idLocal: 'L3', descricao: 'Feira', incluir: false, duplicada: true, avisoDuplicata: 'Igual a outra linha deste extrato' }]);
    expect(screen.getByText(/Igual a outra linha deste extrato/)).toBeInTheDocument();
    expect(importar()).toHaveTextContent('Importar 1');
    await user.click(screen.getByRole('checkbox', { name: /Feira/ }));
    expect(importar()).toHaveTextContent('Importar 2');
  });

  it('oferece as categorias criadas pela pessoa', () => {
    montar([mercado]);
    expect(screen.getByRole('option', { name: 'Bichos' })).toBeInTheDocument();
  });

  it('com banco conectado avisa da duplicação, sem impedir', () => {
    montar([mercado], { temConexaoBancaria: true });
    expect(screen.getByRole('note')).toHaveTextContent(/duas vezes/);
    expect(importar()).toBeEnabled();
  });
});
