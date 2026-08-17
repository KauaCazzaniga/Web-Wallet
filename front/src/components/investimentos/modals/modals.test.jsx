// Testes: modais da aba Investimentos
// Domínio: Investment (RI-1/RI-3) e Goal (RG-1) + acessibilidade do diálogo.
// A regra que motiva a casca compartilhada: o modal precisa **fechar** — por X, por Esc e
// por clique fora — e a saída animada não pode deixar o diálogo preso na tela.
// Rodar: vitest run (npm run test em front/)

import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ModalShell from './ModalShell';
import ModalInvestimento from './ModalInvestimento';
import ModalCofrinho from './ModalCofrinho';
import ModalAporte from './ModalAporte';
import ModalMovimentarCofrinho from './ModalMovimentarCofrinho';
import ModalConfirmacao from './ModalConfirmacao';

describe('ModalShell — fechar o diálogo', () => {
  it('não renderiza nada enquanto está fechado', () => {
    render(<ModalShell aberto={false} titulo="Teste" onFechar={() => {}}><p>corpo</p></ModalShell>);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('expõe o diálogo com o título como nome acessível', () => {
    render(<ModalShell aberto titulo="Registrar aporte" onFechar={() => {}}><p>corpo</p></ModalShell>);
    expect(screen.getByRole('dialog', { name: 'Registrar aporte' })).toBeInTheDocument();
  });

  it('fecha pelo botão X', async () => {
    const user = userEvent.setup();
    const onFechar = vi.fn();
    render(<ModalShell aberto titulo="Teste" onFechar={onFechar}><p>corpo</p></ModalShell>);

    await user.click(screen.getByRole('button', { name: 'Fechar' }));

    expect(onFechar).toHaveBeenCalled();
  });

  it('fecha com Esc (teclado alcança o mesmo que o mouse)', async () => {
    const user = userEvent.setup();
    const onFechar = vi.fn();
    render(<ModalShell aberto titulo="Teste" onFechar={onFechar}><p>corpo</p></ModalShell>);

    await user.keyboard('{Escape}');

    expect(onFechar).toHaveBeenCalled();
  });

  it('não fecha ao clicar dentro da caixa', async () => {
    const user = userEvent.setup();
    const onFechar = vi.fn();
    render(<ModalShell aberto titulo="Teste" onFechar={onFechar}><p>corpo</p></ModalShell>);

    await user.click(screen.getByText('corpo'));

    expect(onFechar).not.toHaveBeenCalled();
  });

  it('desmonta o diálogo ao fechar — a saída animada não o deixa preso na tela', async () => {
    const { rerender } = render(
      <ModalShell aberto titulo="Teste" onFechar={() => {}}><p>corpo</p></ModalShell>,
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    rerender(<ModalShell aberto={false} titulo="Teste" onFechar={() => {}}><p>corpo</p></ModalShell>);

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('ModalInvestimento — RI-3: valor é derivado', () => {
  const form = { tipo: 'CDB', nome: 'CDB Inter', taxa: '110% CDI', valor: '750', mesInicio: '2026-08' };

  it('permite informar o saldo pré-existente na criação', () => {
    render(<ModalInvestimento aberto form={form} />);
    expect(screen.getByLabelText('Valor já aportado (R$)')).not.toBeDisabled();
  });

  it('bloqueia a edição do valor num ativo existente', () => {
    render(<ModalInvestimento aberto edicao form={form} />);
    expect(screen.getByLabelText(/derivado dos aportes/)).toBeDisabled();
  });

  it('explica que o saldo só muda por aporte', () => {
    render(<ModalInvestimento aberto edicao form={form} />);
    expect(screen.getByText(/Use .Aportar. para movimentá-lo/)).toBeInTheDocument();
  });

  it('propaga a mudança de campo para a página', async () => {
    const user = userEvent.setup();
    const onChangeCampo = vi.fn();
    render(<ModalInvestimento aberto form={form} onChangeCampo={onChangeCampo} />);

    await user.type(screen.getByLabelText('Nome / Descrição'), '!');

    expect(onChangeCampo).toHaveBeenCalledWith('nome', 'CDB Inter!');
  });

  it('oferece todos os tipos de ativo válidos', () => {
    render(<ModalInvestimento aberto form={form} />);
    expect(screen.getByRole('option', { name: /Tesouro Direto/ })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Cripto/ })).toBeInTheDocument();
  });
});

describe('ModalCofrinho — cadastro da meta', () => {
  const form = { nome: 'Viagem', icone: '✈️', cor: '#3b82f6', meta: '2000', prazo: '' };

  it('não expõe o saldo atual (é projeção derivada das transações)', () => {
    render(<ModalCofrinho aberto form={form} />);
    expect(screen.queryByLabelText(/Valor atual/i)).not.toBeInTheDocument();
  });

  it('propaga a escolha de ícone', async () => {
    const user = userEvent.setup();
    const onChangeCampo = vi.fn();
    render(<ModalCofrinho aberto form={form} onChangeCampo={onChangeCampo} />);

    await user.click(screen.getByRole('button', { name: 'Ícone 🚗' }));

    expect(onChangeCampo).toHaveBeenCalledWith('icone', '🚗');
  });

  it('propaga a escolha de cor', async () => {
    const user = userEvent.setup();
    const onChangeCampo = vi.fn();
    render(<ModalCofrinho aberto form={form} onChangeCampo={onChangeCampo} />);

    await user.click(screen.getByRole('button', { name: 'Cor #8b5cf6' }));

    expect(onChangeCampo).toHaveBeenCalledWith('cor', '#8b5cf6');
  });

  it('só oferece excluir quando está editando', () => {
    const { rerender } = render(<ModalCofrinho aberto form={form} />);
    expect(screen.queryByRole('button', { name: 'Excluir' })).not.toBeInTheDocument();

    rerender(<ModalCofrinho aberto edicao form={form} />);
    expect(screen.getByRole('button', { name: 'Excluir' })).toBeInTheDocument();
  });
});

describe('ModalAporte — RI-1: aporte é transação vinculada', () => {
  it('avisa que o aporte entra como despesa do mês', () => {
    render(<ModalAporte aberto ativo={{ id: 'a1', nome: 'CDB Inter' }} />);
    expect(screen.getByText(/entra como despesa no fluxo de caixa/)).toBeInTheDocument();
  });

  it('identifica o ativo alvo', () => {
    render(<ModalAporte aberto ativo={{ id: 'a1', nome: 'CDB Inter' }} />);
    expect(screen.getByText('CDB Inter')).toBeInTheDocument();
  });

  it('mantém o nome do ativo durante a saída animada', () => {
    // Contrato com a página: no fechamento só `aberto` vira false — o alvo continua, senão
    // o nome sumiria no meio do fade de saída.
    const ativo = { id: 'a1', nome: 'CDB Inter' };
    const { rerender } = render(<ModalAporte aberto ativo={ativo} />);

    rerender(<ModalAporte aberto={false} ativo={ativo} />);

    expect(screen.getByText('CDB Inter')).toBeInTheDocument();
  });

  it('confirma o aporte', async () => {
    const user = userEvent.setup();
    const onConfirmar = vi.fn();
    render(<ModalAporte aberto ativo={{ id: 'a1', nome: 'CDB' }} valor="500" onConfirmar={onConfirmar} />);

    await user.click(screen.getByRole('button', { name: 'Confirmar' }));

    expect(onConfirmar).toHaveBeenCalled();
  });
});

describe('ModalMovimentarCofrinho — depósito e saque', () => {
  it('explica a convenção de sinal do valor', () => {
    render(<ModalMovimentarCofrinho aberto cofrinho={{ id: 'c1', nome: 'Viagem', cor: '#3b82f6' }} />);
    expect(screen.getByText(/positivo para depositar ou negativo para sacar/)).toBeInTheDocument();
  });

  it('aceita valor negativo no campo (saque)', () => {
    render(<ModalMovimentarCofrinho aberto cofrinho={{ id: 'c1', nome: 'Viagem' }} valor="-200" />);
    expect(screen.getByLabelText('Valor (R$)')).toHaveValue(-200);
  });
});

describe('ModalConfirmacao — ação destrutiva', () => {
  it('avisa que a ação é irreversível', () => {
    render(<ModalConfirmacao aberto titulo="Excluir investimento" />);
    expect(screen.getByText(/Esta ação não pode ser desfeita/)).toBeInTheDocument();
  });

  it('confirma a exclusão', async () => {
    const user = userEvent.setup();
    const onConfirmar = vi.fn();
    render(<ModalConfirmacao aberto titulo="Excluir cofrinho" onConfirmar={onConfirmar} />);

    await user.click(screen.getByRole('button', { name: 'Excluir' }));

    expect(onConfirmar).toHaveBeenCalled();
  });

  it('desabilita os botões enquanto a exclusão está em curso', () => {
    render(<ModalConfirmacao aberto titulo="Excluir cofrinho" processando />);
    expect(screen.getByRole('button', { name: 'Removendo…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled();
  });
});
