// Testes: modais da aba Investimentos
// Domínio: Investment (RI-1/RI-3) + acessibilidade do diálogo.
// A regra que motiva a casca compartilhada: o modal precisa **fechar** — por X, por Esc e
// por clique fora — e a saída animada não pode deixar o diálogo preso na tela.
// Rodar: vitest run (npm run test em front/)

import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ModalShell from './ModalShell';
import ModalInvestimento from './ModalInvestimento';
import ModalAporte from './ModalAporte';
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

  it('com investimentos congelados, não manda usar uma ação que está pausada', () => {
    render(<ModalInvestimento aberto edicao congelado form={form} />);
    expect(screen.getByText(/fica como está enquanto os aportes em ativos/)).toBeInTheDocument();
    expect(screen.queryByText(/Use .Aportar./)).not.toBeInTheDocument();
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

describe('ModalInvestimento — RR-1: rendimento derivado é read-only', () => {
  const form = { tipo: 'CDB', nome: 'CDB Inter', taxa: '110% CDI', valor: '750', rendimento: '', mesInicio: '2026-08' };

  const derivado = {
    rendimentoCalculado: true, indexador: 'CDI',
    rendimento: 412.83, rendimentoLiquido: 350.91,
  };
  const manual = {
    rendimentoCalculado: false, indexador: null,
    rendimento: 120, rendimentoLiquido: 0,
  };

  it('bloqueia o campo de rendimento quando ele vem da taxa contratada', () => {
    render(<ModalInvestimento aberto edicao form={form} derivado={derivado} />);
    expect(screen.getByLabelText(/derivado da taxa/)).toBeDisabled();
  });

  it('mostra o rendimento derivado que o backend calculou', () => {
    render(<ModalInvestimento aberto edicao form={form} derivado={derivado} />);
    expect(screen.getByLabelText(/derivado da taxa/)).toHaveValue(412.83);
  });

  it('confirma sob a taxa qual indexador foi reconhecido', () => {
    render(<ModalInvestimento aberto edicao form={form} derivado={derivado} />);
    expect(screen.getByText(/Indexador reconhecido: CDI/)).toBeInTheDocument();
  });

  it('explica que o número se atualiza sozinho e informa o líquido', () => {
    render(<ModalInvestimento aberto edicao form={form} derivado={derivado} />);
    expect(screen.getByText(/atualiza sozinho/)).toBeInTheDocument();
    expect(screen.getByText(/Líquido de IR e IOF: R\$\s*350,91/)).toBeInTheDocument();
  });

  it('libera o campo quando a taxa não é interpretável', () => {
    // Sem indexador reconhecido o rendimento continua sendo digitação manual (RR-1).
    render(<ModalInvestimento aberto edicao form={{ ...form, taxa: 'Variável', rendimento: '120' }} derivado={manual} />);
    const campo = screen.getByLabelText('Rendimento acumulado (R$)');
    expect(campo).not.toBeDisabled();
    expect(campo).toHaveValue(120);
  });

  it('não mostra o selo do indexador num ativo manual', () => {
    render(<ModalInvestimento aberto edicao form={form} derivado={manual} />);
    expect(screen.queryByText(/Indexador reconhecido/)).not.toBeInTheDocument();
  });

  it('propaga a edição do rendimento manual para a página', async () => {
    const user = userEvent.setup();
    const onChangeCampo = vi.fn();
    render(
      <ModalInvestimento
        aberto edicao
        form={{ ...form, taxa: 'Variável', rendimento: '12' }}
        derivado={manual}
        onChangeCampo={onChangeCampo}
      />,
    );

    await user.type(screen.getByLabelText('Rendimento acumulado (R$)'), '3');

    expect(onChangeCampo).toHaveBeenCalledWith('rendimento', '123');
  });

  it('não oferece o campo na criação — ainda não há curva nem histórico', () => {
    render(<ModalInvestimento aberto form={form} />);
    expect(screen.queryByLabelText(/Rendimento acumulado/)).not.toBeInTheDocument();
  });
});

describe('ModalAporte — RI-1: aporte é transação vinculada', () => {
  it('avisa que o aporte é transferência e não conta como despesa', () => {
    render(<ModalAporte aberto ativo={{ id: 'a1', nome: 'CDB Inter' }} />);
    expect(screen.getByText(/como transferência e não conta como despesa/)).toBeInTheDocument();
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

describe('ModalConfirmacao — ação destrutiva', () => {
  it('avisa que a ação é irreversível', () => {
    render(<ModalConfirmacao aberto titulo="Excluir investimento" />);
    expect(screen.getByText(/Esta ação não pode ser desfeita/)).toBeInTheDocument();
  });

  it('confirma a exclusão', async () => {
    const user = userEvent.setup();
    const onConfirmar = vi.fn();
    render(<ModalConfirmacao aberto titulo="Excluir investimento" onConfirmar={onConfirmar} />);

    await user.click(screen.getByRole('button', { name: 'Excluir' }));

    expect(onConfirmar).toHaveBeenCalled();
  });

  it('desabilita os botões enquanto a exclusão está em curso', () => {
    render(<ModalConfirmacao aberto titulo="Excluir investimento" processando />);
    expect(screen.getByRole('button', { name: 'Removendo…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled();
  });
});
