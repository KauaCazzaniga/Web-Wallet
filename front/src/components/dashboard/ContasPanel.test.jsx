// Testes: ContasPanel
// Domínio: saldos por conta e estado da conexão bancária.

import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ContasPanel from './ContasPanel';

const base = {
  disponivel: true, configurado: true,
  conexoes: [{ id: 'a', nome: 'Banco Azul', status: 'ok', ultimaSincronizacao: new Date().toISOString(), erro: null }],
  contas: [
    { _id: 'c1', banco: 'Banco Azul', nome: 'Conta Corrente', numeroFinal: '1234', tipo: 'corrente', saldo: 1500 },
    { _id: 'c2', banco: 'Banco Azul', nome: 'Cartão Gold', numeroFinal: '9876', tipo: 'cartao', saldo: 1000, limite: 5000,
      fatura: { vencimento: '2027-01-10', valor: 400, futuras: 600 } },
  ],
  totalDisponivel: 1500, totalCartoes: 1000, totalFaturas: 400,
  carregandoContas: false, erroContas: false, sincronizando: false, conexaoAtual: null, mensagem: '',
  sincronizarAgora: vi.fn(), recarregarContas: vi.fn(),
};
const montar = (extra = {}) => render(<ContasPanel sincronizacao={{ ...base, ...extra }} />);

describe('ContasPanel — saldos', () => {
  it('mostra disponível e fatura separados, sem subtrair um do outro', () => {
    montar();
    expect(screen.getByText('Disponível em contas').parentElement).toHaveTextContent(/R\$\s1\.500,00/);
    expect(screen.getByText('Fatura atual dos cartões').parentElement).toHaveTextContent(/R\$\s400,00/);
    expect(screen.queryByText(/1\.100,00/)).not.toBeInTheDocument();
  });

  it('lista cada conta no seu grupo', () => {
    montar();
    expect(within(screen.getByRole('region', { name: 'Saldo por conta' })).getByText('Conta Corrente ••1234')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Fatura por cartão' })).getByText('Cartão Gold ••9876')).toBeInTheDocument();
  });

  it('fatura não inclui parcelas futuras, que aparecem só como detalhe', () => {
    montar();
    const cartao = within(screen.getByRole('region', { name: 'Fatura por cartão' })).getByRole('listitem');
    expect(cartao).toHaveTextContent(/Vence em 10\/01 · Parcelas futuras: R\$\s600,00 · Limite usado: R\$\s1\.000,00 de R\$\s5\.000,00/);
    expect(cartao).toHaveTextContent(/R\$\s400,00$/);
  });

  it('sem fatura informada, chama o número de limite usado', () => {
    montar({ contas: [base.contas[0], { ...base.contas[1], fatura: null }] });
    expect(screen.getByText('Limite usado nos cartões').parentElement).toHaveTextContent(/R\$\s1\.000,00/);
    expect(screen.queryByText(/Fatura/)).not.toBeInTheDocument();
  });

  it('falha nos saldos oferece nova tentativa e mantém os últimos valores', async () => {
    const recarregarContas = vi.fn();
    montar({ erroContas: true, recarregarContas });
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(recarregarContas).toHaveBeenCalledOnce();
    expect(screen.getByText('Conta Corrente ••1234')).toBeInTheDocument();
  });
});

describe('ContasPanel — sincronização', () => {
  it('sincroniza pelo botão', async () => {
    const sincronizarAgora = vi.fn();
    montar({ sincronizarAgora });
    await userEvent.click(screen.getByRole('button', { name: 'Sincronizar agora' }));
    expect(sincronizarAgora).toHaveBeenCalledOnce();
  });

  it('não aceita novo clique enquanto sincroniza', async () => {
    const sincronizarAgora = vi.fn();
    montar({ sincronizarAgora, sincronizando: true, conexaoAtual: 'a' });
    const botao = screen.getByRole('button', { name: 'Sincronizando…' });
    await userEvent.click(botao);
    expect(botao).toHaveAttribute('aria-disabled', 'true');
    expect(sincronizarAgora).not.toHaveBeenCalled();
  });

  it('mostra última atualização e erro de cada conexão', () => {
    montar({ conexoes: [
      base.conexoes[0],
      { id: 'b', nome: 'Banco Verde', status: 'erro', ultimaSincronizacao: null, erro: 'Banco fora do ar.' },
    ] });
    const itens = within(screen.getByRole('list', { name: 'Conexões bancárias' })).getAllByRole('listitem');
    expect(itens[0]).toHaveTextContent(/atualizado hoje às/);
    expect(itens[1]).toHaveTextContent(/ainda não sincronizado.*Banco fora do ar\./);
  });

  it('anuncia o resultado para leitores de tela', () => {
    montar({ mensagem: '3 transações novas.' });
    expect(screen.getByRole('status')).toHaveTextContent('3 transações novas.');
  });

  it('usuário sem a integração não vê nada', () => {
    const { container } = montar({ disponivel: false });
    expect(container).toBeEmptyDOMElement();
  });

  it('integração sem banco configurado explica a ausência e não oferece sincronizar', () => {
    montar({ configurado: false, conexoes: [], contas: [] });
    expect(screen.getByText(/Nenhum banco conectado ainda/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
