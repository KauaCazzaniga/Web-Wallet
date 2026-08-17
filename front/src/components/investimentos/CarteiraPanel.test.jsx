// Testes: CarteiraPanel + AtivoRow
// Domínio: Investment — leitura da carteira e acesso às ações do ativo.
// Cobre a regra de participação (fatia de cada ativo no total) e a interação decidida no
// redesenho: as ações aparecem com hover/foco, mas **nunca** somem do DOM — teclado e
// leitor de tela precisam alcançá-las.
// Rodar: vitest run (npm run test em front/)

import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CarteiraPanel from './CarteiraPanel';

const ativos = [
  { id: 'a1', nome: 'CDB Inter', tipo: 'CDB', taxa: '110% CDI', valor: 750, rendimento: 0 },
  { id: 'a2', nome: 'Tesouro Selic', tipo: 'Tesouro', taxa: 'Selic + 0,1%', valor: 250, rendimento: 0 },
];

describe('CarteiraPanel — leitura da carteira', () => {
  it('lista cada ativo com seu saldo aportado', () => {
    render(<CarteiraPanel investimentos={ativos} total={1000} />);
    expect(screen.getByText('CDB Inter')).toBeInTheDocument();
    expect(screen.getByText('R$ 750,00')).toBeInTheDocument();
  });

  it('mostra a participação de cada ativo no total da carteira', () => {
    render(<CarteiraPanel investimentos={ativos} total={1000} />);
    expect(screen.getByText('75% da carteira')).toBeInTheDocument();
    expect(screen.getByText('25% da carteira')).toBeInTheDocument();
  });

  it('inclui o rendimento na base da participação (fatias somam 100%)', () => {
    render(
      <CarteiraPanel
        investimentos={[
          { id: 'a1', nome: 'CDB', tipo: 'CDB', taxa: '', valor: 500, rendimento: 500 },
          { id: 'a2', nome: 'FII', tipo: 'FII', taxa: '', valor: 1000, rendimento: 0 },
        ]}
        total={2000}
      />,
    );
    expect(screen.getAllByText('50% da carteira')).toHaveLength(2);
  });

  it('exibe o total investido no rodapé', () => {
    render(<CarteiraPanel investimentos={ativos} total={1000} />);
    expect(screen.getByText('R$ 1.000,00')).toBeInTheDocument();
  });

  it('convida a registrar o primeiro investimento quando a carteira está vazia', () => {
    render(<CarteiraPanel investimentos={[]} total={0} />);
    expect(screen.getByText('Nenhum investimento registrado ainda.')).toBeInTheDocument();
  });

  it('não mostra rodapé de total com a carteira vazia', () => {
    render(<CarteiraPanel investimentos={[]} total={0} />);
    expect(screen.queryByText(/Total investido/)).not.toBeInTheDocument();
  });
});

describe('AtivoRow — ações do ativo', () => {
  it('revela as ações quando o cursor entra na linha', async () => {
    const user = userEvent.setup();
    const { container } = render(<CarteiraPanel investimentos={ativos} total={1000} />);

    const linha = container.querySelector('[data-acoes]');
    expect(linha).toHaveAttribute('data-acoes', 'oculto');

    await user.hover(linha);

    expect(linha).toHaveAttribute('data-acoes', 'visivel');
  });

  it('esconde as ações de volta quando o cursor sai', async () => {
    const user = userEvent.setup();
    const { container } = render(<CarteiraPanel investimentos={ativos} total={1000} />);

    const linha = container.querySelector('[data-acoes]');
    await user.hover(linha);
    await user.unhover(linha);

    expect(linha).toHaveAttribute('data-acoes', 'oculto');
  });

  it('mantém as ações alcançáveis sem hover (teclado e leitor de tela)', () => {
    render(<CarteiraPanel investimentos={ativos} total={1000} />);
    expect(screen.getByRole('button', { name: 'Aportar em CDB Inter' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Editar CDB Inter' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Excluir CDB Inter' })).toBeInTheDocument();
  });

  it('revela as ações com foco de teclado', async () => {
    const user = userEvent.setup();
    const { container } = render(<CarteiraPanel investimentos={ativos} total={1000} />);

    const linha = container.querySelector('[data-acoes]');
    await user.click(screen.getByRole('button', { name: 'Aportar em CDB Inter' }));

    expect(linha).toHaveAttribute('data-acoes', 'visivel');
  });

  it('aciona o aporte do ativo clicado', async () => {
    const user = userEvent.setup();
    const onAportar = vi.fn();
    render(<CarteiraPanel investimentos={ativos} total={1000} onAportar={onAportar} />);

    await user.click(screen.getByRole('button', { name: 'Aportar em Tesouro Selic' }));

    expect(onAportar).toHaveBeenCalledWith(expect.objectContaining({ id: 'a2' }));
  });

  it('aciona a edição do ativo clicado', async () => {
    const user = userEvent.setup();
    const onEditar = vi.fn();
    render(<CarteiraPanel investimentos={ativos} total={1000} onEditar={onEditar} />);

    await user.click(screen.getByRole('button', { name: 'Editar CDB Inter' }));

    expect(onEditar).toHaveBeenCalledWith(expect.objectContaining({ id: 'a1' }));
  });

  it('aciona a exclusão do ativo clicado', async () => {
    const user = userEvent.setup();
    const onExcluir = vi.fn();
    render(<CarteiraPanel investimentos={ativos} total={1000} onExcluir={onExcluir} />);

    await user.click(screen.getByRole('button', { name: 'Excluir CDB Inter' }));

    expect(onExcluir).toHaveBeenCalledWith(expect.objectContaining({ id: 'a1' }));
  });

  it('abre o cadastro de investimento pelo botão do painel', async () => {
    const user = userEvent.setup();
    const onNovo = vi.fn();
    render(<CarteiraPanel investimentos={ativos} total={1000} onNovo={onNovo} />);

    await user.click(screen.getByRole('button', { name: /Investimento/ }));

    expect(onNovo).toHaveBeenCalled();
  });

  it('classifica ativo de tipo desconhecido como "Outro" em vez de quebrar', () => {
    render(
      <CarteiraPanel
        investimentos={[{ id: 'x', nome: 'Debênture X', tipo: 'Debênture', taxa: '', valor: 100, rendimento: 0 }]}
        total={100}
      />,
    );
    const linha = screen.getByText('Debênture X').closest('[data-acoes]');
    expect(within(linha).getByText('Outro')).toBeInTheDocument();
  });
});
