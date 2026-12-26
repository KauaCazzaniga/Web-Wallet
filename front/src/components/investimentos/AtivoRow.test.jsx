// Testes: AtivoRow — a linha da carteira (RR-1/RR-6 na UI)
// Este bloco não tinha suíte. Cobre o que a linha promete ao usuário: o bruto é o número
// principal, o líquido é leitura secundária, o selo do indexador só aparece quando o
// rendimento é de fato acompanhado, e as ações continuam alcançáveis por teclado.
// Rodar: npm run test (em front/)

import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AtivoRow from './AtivoRow';

const DERIVADO = {
  id: 'a1',
  nome: 'CDB Inter',
  tipo: 'CDB',
  taxa: '110% CDI',
  valor: 5000,
  rendimento: 412.83,
  rendimentoLiquido: 350.91,
  rendimentoCalculado: true,
  indexador: 'CDI',
};

const MANUAL = {
  id: 'a2',
  nome: 'PETR4',
  tipo: 'Ações',
  taxa: 'Variável',
  valor: 2000,
  rendimento: 120,
  rendimentoLiquido: 0,
  rendimentoCalculado: false,
  indexador: null,
};

const montar = (investimento = DERIVADO, props = {}) =>
  render(<AtivoRow investimento={investimento} fatia={0.5} {...props} />);

const blocoRendimento = () => within(document.querySelector('[data-rendimento]'));

describe('AtivoRow — rendimento bruto e líquido', () => {
  it('mostra o rendimento bruto como número principal', () => {
    montar();
    expect(blocoRendimento().getByText(/R\$\s*412,83/)).toBeInTheDocument();
  });

  it('mostra o líquido de IR e IOF como leitura secundária', () => {
    montar();
    expect(blocoRendimento().getByText(/R\$\s*350,91\s*líquido/)).toBeInTheDocument();
  });

  it('não repete o número quando o ativo é isento e bruto e líquido coincidem', () => {
    // LCI/LCA/poupança: repetir o mesmo valor duas vezes só faria ruído.
    montar({ ...DERIVADO, tipo: 'LCI', rendimento: 300, rendimentoLiquido: 300 });
    expect(blocoRendimento().queryByText(/líquido/)).not.toBeInTheDocument();
  });

  it('ativo de rendimento manual não exibe líquido', () => {
    montar(MANUAL);
    expect(blocoRendimento().queryByText(/líquido/)).not.toBeInTheDocument();
    expect(blocoRendimento().getByText(/R\$\s*120,00/)).toBeInTheDocument();
  });

  it('rendimento zerado não quebra a linha', () => {
    montar({ ...DERIVADO, rendimento: 0, rendimentoLiquido: 0 });
    expect(blocoRendimento().getByText(/R\$\s*0,00/)).toBeInTheDocument();
    expect(blocoRendimento().queryByText(/líquido/)).not.toBeInTheDocument();
  });

  it('formata o dinheiro em BRL, nunca float cru', () => {
    montar({ ...DERIVADO, valor: 1000.5, rendimento: 0.1, rendimentoLiquido: 0 });
    expect(screen.queryByText('1000.5')).not.toBeInTheDocument();
    expect(screen.getByText(/R\$\s*1\.000,50/)).toBeInTheDocument();
  });
});

describe('AtivoRow — selo do indexador', () => {
  it('mostra o indexador reconhecido quando o rendimento é derivado', () => {
    montar();
    expect(screen.getByText('CDI')).toBeInTheDocument();
  });

  it('ativo manual não ganha selo', () => {
    // O selo comunica "este número é acompanhado" — num ativo manual seria mentira.
    montar(MANUAL);
    expect(document.querySelector('[data-indexador]')).toBe(null);
  });

  it('marca a linha como derivada ou manual para leitura de estado', () => {
    const { unmount } = montar();
    expect(document.querySelector('[data-rendimento]').dataset.rendimento).toBe('derivado');
    unmount();

    montar(MANUAL);
    expect(document.querySelector('[data-rendimento]').dataset.rendimento).toBe('manual');
  });

  it('exibe a taxa contratada ao lado do tipo', () => {
    montar();
    expect(screen.getByText('110% CDI')).toBeInTheDocument();
    expect(screen.getByText('CDB')).toBeInTheDocument();
  });
});

describe('AtivoRow — ações continuam acessíveis', () => {
  it('expõe aportar, editar e excluir com o nome do ativo', () => {
    montar();
    expect(screen.getByRole('button', { name: 'Aportar em CDB Inter' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Editar CDB Inter' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Excluir CDB Inter' })).toBeInTheDocument();
  });

  it('chama o handler com o ativo da linha', async () => {
    const onAportar = vi.fn();
    montar(DERIVADO, { onAportar });

    await userEvent.click(screen.getByRole('button', { name: 'Aportar em CDB Inter' }));

    expect(onAportar).toHaveBeenCalledWith(DERIVADO);
  });

  it('aporte pausado não dispara, mas segue focável e com o motivo descrito (RP-12)', async () => {
    const onAportar = vi.fn();
    render(
      <>
        <p id="motivo">Aportes pausados por enquanto.</p>
        <AtivoRow investimento={DERIVADO} onAportar={onAportar} idMotivoAportePausado="motivo" />
      </>,
    );
    const aportar = screen.getByRole('button', { name: 'Aportar em CDB Inter' });

    await userEvent.click(aportar);

    expect(onAportar).not.toHaveBeenCalled();
    expect(aportar).toHaveFocus();
    expect(aportar).toHaveAccessibleDescription('Aportes pausados por enquanto.');
  });

  it('revela as ações no hover sem tirá-las do DOM', async () => {
    montar();
    const linha = document.querySelector('[data-acoes]');
    expect(linha.dataset.acoes).toBe('oculto');

    await userEvent.hover(linha);

    expect(linha.dataset.acoes).toBe('visivel');
  });
});
