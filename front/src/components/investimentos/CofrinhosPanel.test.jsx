// Testes: CofrinhosPanel + CofrinhoCard
// Domínio: Goal/Cofrinho — invariantes de exibição do progresso da meta.
// A regra mais importante coberta aqui: **saldo de cofrinho nunca é exibido negativo**,
// nem no número nem na barra de progresso.
// Rodar: vitest run (npm run test em front/)

import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CofrinhosPanel from './CofrinhosPanel';

const cofrinho = (o = {}) => ({
  id: 'c1', nome: 'Viagem Europa', icone: '✈️', cor: '#3b82f6',
  meta: 2000, atual: 500, prazo: null, ...o,
});

const cartao = (nome) => screen.getByText(nome).closest('[data-concluido]');

describe('CofrinhosPanel — leitura das metas', () => {
  it('lista cada cofrinho com saldo e meta', () => {
    render(<CofrinhosPanel cofrinhos={[cofrinho()]} />);
    expect(screen.getByText('Viagem Europa')).toBeInTheDocument();
    expect(screen.getByText('R$ 500,00')).toBeInTheDocument();
    expect(screen.getByText('de R$ 2.000,00')).toBeInTheDocument();
  });

  it('mostra o percentual atingido da meta', () => {
    render(<CofrinhosPanel cofrinhos={[cofrinho()]} />);
    expect(within(cartao('Viagem Europa')).getByText('25%')).toBeInTheDocument();
  });

  it('convida a criar o primeiro cofrinho quando não há nenhum', () => {
    render(<CofrinhosPanel cofrinhos={[]} />);
    expect(screen.getByText('Nenhum cofrinho criado ainda.')).toBeInTheDocument();
  });
});

describe('CofrinhoCard — invariantes do saldo', () => {
  it('nunca exibe saldo negativo', () => {
    render(<CofrinhosPanel cofrinhos={[cofrinho({ atual: -300 })]} />);
    expect(screen.getByText('R$ 0,00')).toBeInTheDocument();
    expect(screen.queryByText('-R$ 300,00')).not.toBeInTheDocument();
  });

  it('satura o progresso em 100% quando a meta foi superada', () => {
    render(<CofrinhosPanel cofrinhos={[cofrinho({ atual: 3000 })]} />);
    expect(within(cartao('Viagem Europa')).getByText('100%')).toBeInTheDocument();
  });

  it('marca o cofrinho concluído de forma distinta', () => {
    render(<CofrinhosPanel cofrinhos={[cofrinho({ atual: 2000 })]} />);
    expect(cartao('Viagem Europa')).toHaveAttribute('data-concluido', 'sim');
    expect(screen.getByText('Concluído')).toBeInTheDocument();
  });

  it('não marca como concluído quem ainda não bateu a meta', () => {
    render(<CofrinhosPanel cofrinhos={[cofrinho({ atual: 1999 })]} />);
    expect(cartao('Viagem Europa')).toHaveAttribute('data-concluido', 'nao');
    expect(screen.queryByText('Concluído')).not.toBeInTheDocument();
  });
});

describe('CofrinhoCard — prazo', () => {
  it('mostra os meses restantes quando há prazo', () => {
    const daquiTresMeses = new Date();
    daquiTresMeses.setMonth(daquiTresMeses.getMonth() + 3);
    const prazo = `${daquiTresMeses.getFullYear()}-${String(daquiTresMeses.getMonth() + 1).padStart(2, '0')}`;

    render(<CofrinhosPanel cofrinhos={[cofrinho({ prazo })]} />);

    expect(screen.getByText('3m restantes')).toBeInTheDocument();
  });

  it('avisa quando o prazo já encerrou', () => {
    render(<CofrinhosPanel cofrinhos={[cofrinho({ prazo: '2020-01' })]} />);
    expect(screen.getByText(/prazo encerrado/)).toBeInTheDocument();
  });

  it('não mostra linha de prazo quando não há prazo definido', () => {
    render(<CofrinhosPanel cofrinhos={[cofrinho({ prazo: null })]} />);
    expect(screen.queryByText(/restantes/)).not.toBeInTheDocument();
  });
});

describe('CofrinhoCard — ações', () => {
  it('aciona a movimentação do cofrinho clicado', async () => {
    const user = userEvent.setup();
    const onMovimentar = vi.fn();
    render(<CofrinhosPanel cofrinhos={[cofrinho()]} onMovimentar={onMovimentar} />);

    await user.click(screen.getByRole('button', { name: 'Movimentar Viagem Europa' }));

    expect(onMovimentar).toHaveBeenCalledWith(expect.objectContaining({ id: 'c1' }));
  });

  it('aciona a edição do cofrinho clicado', async () => {
    const user = userEvent.setup();
    const onEditar = vi.fn();
    render(<CofrinhosPanel cofrinhos={[cofrinho()]} onEditar={onEditar} />);

    await user.click(screen.getByRole('button', { name: 'Editar Viagem Europa' }));

    expect(onEditar).toHaveBeenCalledWith(expect.objectContaining({ id: 'c1' }));
  });

  it('abre o cadastro de cofrinho pelo botão do painel', async () => {
    const user = userEvent.setup();
    const onNovo = vi.fn();
    render(<CofrinhosPanel cofrinhos={[]} onNovo={onNovo} />);

    await user.click(screen.getByRole('button', { name: /Cofrinho/ }));

    expect(onNovo).toHaveBeenCalled();
  });
});
