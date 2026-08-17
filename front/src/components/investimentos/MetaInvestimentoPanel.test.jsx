// Testes: MetaInvestimentoPanel
// Domínio: Investment (config de meta mensal — RM-1/RM-4).
// Cobre a hierarquia decidida no redesenho: o cartão de meta é o protagonista e a
// configuração (renda + percentual) só aparece atrás do botão editar.
// Rodar: vitest run (npm run test em front/)

import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MetaInvestimentoPanel from './MetaInvestimentoPanel';

describe('MetaInvestimentoPanel — a meta é o protagonista', () => {
  it('mostra o progresso da meta sem exigir nenhum clique', () => {
    render(<MetaInvestimentoPanel aportadoNoMes={300} sugestaoMensal={1000} rendaInput="10000" percentInt={10} />);
    expect(screen.getByText('R$ 300,00')).toBeInTheDocument();
    expect(screen.getByText(/de R\$ 1\.000,00 sugeridos no mês/)).toBeInTheDocument();
  });

  it('mantém a configuração escondida até o usuário pedir', () => {
    render(<MetaInvestimentoPanel aportadoNoMes={300} sugestaoMensal={1000} rendaInput="10000" />);
    expect(screen.queryByLabelText('Renda mensal (R$)')).not.toBeInTheDocument();
  });

  it('resume a regra da sugestão sem abrir o formulário', () => {
    render(<MetaInvestimentoPanel aportadoNoMes={0} sugestaoMensal={1000} rendaInput="10000" percentInt={10} />);
    expect(screen.getByText(/Sugestão de/)).toHaveTextContent('10%');
    expect(screen.getByText(/Sugestão de/)).toHaveTextContent('R$ 10.000,00');
  });

  it('avisa quando a renda ainda não foi configurada', () => {
    render(<MetaInvestimentoPanel aportadoNoMes={0} sugestaoMensal={0} rendaInput="" />);
    expect(screen.getByText('Renda mensal ainda não configurada')).toBeInTheDocument();
  });
});

describe('MetaInvestimentoPanel — editar a meta', () => {
  it('revela renda e percentual ao clicar em editar', async () => {
    const user = userEvent.setup();
    render(<MetaInvestimentoPanel aportadoNoMes={300} sugestaoMensal={1000} rendaInput="10000" percentInt={10} />);

    await user.click(screen.getByRole('button', { name: /Editar meta/ }));

    expect(await screen.findByLabelText('Renda mensal (R$)')).toBeInTheDocument();
    expect(screen.getByLabelText('Percentual de sugestão')).toBeInTheDocument();
  });

  it('anuncia o estado do disclosure para leitores de tela', async () => {
    const user = userEvent.setup();
    render(<MetaInvestimentoPanel aportadoNoMes={0} sugestaoMensal={1000} rendaInput="10000" />);

    const botao = screen.getByRole('button', { name: /Editar meta/ });
    expect(botao).toHaveAttribute('aria-expanded', 'false');

    await user.click(botao);

    expect(screen.getByRole('button', { name: /Fechar/ })).toHaveAttribute('aria-expanded', 'true');
  });

  it('abre a configuração pelo CTA de renda não configurada', async () => {
    const user = userEvent.setup();
    render(<MetaInvestimentoPanel aportadoNoMes={0} sugestaoMensal={0} rendaInput="" />);

    await user.click(screen.getByRole('button', { name: 'Informe sua renda' }));

    expect(await screen.findByLabelText('Renda mensal (R$)')).toBeInTheDocument();
  });

  it('propaga a mudança de percentual para a página', async () => {
    const user = userEvent.setup();
    const onChangePercent = vi.fn();
    render(
      <MetaInvestimentoPanel
        aportadoNoMes={0} sugestaoMensal={1000} rendaInput="10000" percentInt={10}
        onChangePercent={onChangePercent}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Editar meta/ }));
    const slider = await screen.findByLabelText('Percentual de sugestão');
    // `input[type=range]` não reage a teclado em jsdom — a mudança é disparada direto.
    fireEvent.change(slider, { target: { value: '25' } });

    expect(onChangePercent).toHaveBeenCalledWith(25);
  });

  it('fecha a configuração quando o salvamento dá certo', async () => {
    const user = userEvent.setup();
    const onSalvar = vi.fn().mockResolvedValue(true);
    render(
      <MetaInvestimentoPanel aportadoNoMes={0} sugestaoMensal={1000} rendaInput="10000" onSalvar={onSalvar} />,
    );

    await user.click(screen.getByRole('button', { name: /Editar meta/ }));
    await user.click(await screen.findByRole('button', { name: 'Salvar meta' }));

    expect(onSalvar).toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByLabelText('Renda mensal (R$)')).not.toBeInTheDocument());
  });

  it('mantém a configuração aberta quando o salvamento falha', async () => {
    const user = userEvent.setup();
    const onSalvar = vi.fn().mockResolvedValue(false);
    render(
      <MetaInvestimentoPanel aportadoNoMes={0} sugestaoMensal={1000} rendaInput="10000" onSalvar={onSalvar} />,
    );

    await user.click(screen.getByRole('button', { name: /Editar meta/ }));
    await user.click(await screen.findByRole('button', { name: 'Salvar meta' }));

    expect(screen.getByLabelText('Renda mensal (R$)')).toBeInTheDocument();
  });

  it('fecha a configuração pelo cancelar', async () => {
    const user = userEvent.setup();
    render(<MetaInvestimentoPanel aportadoNoMes={0} sugestaoMensal={1000} rendaInput="10000" />);

    await user.click(screen.getByRole('button', { name: /Editar meta/ }));
    await user.click(await screen.findByRole('button', { name: 'Cancelar' }));

    await waitFor(() => expect(screen.queryByLabelText('Renda mensal (R$)')).not.toBeInTheDocument());
  });
});
