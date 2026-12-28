// Testes: CabeNoMes (página inicial)
// Domínio: Orçamento: experimentar um gasto mostra quanto sobra, por teclado e leitor de tela também.

import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CabeNoMes from './CabeNoMes';

const secao = () => screen.getByRole('region', { name: 'Cabe no mês?' });
const abrir = () => { render(<CabeNoMes />); return userEvent.setup(); };

describe('Cabe no mês?', () => {
  it('uma sugestão muda o que sobra e é anunciada; tocar de novo desfaz', async () => {
    const user = abrir();
    expect(secao()).toHaveTextContent(/Ainda cabem\s*R\$\s2\.100,00/);
    const presente = screen.getByRole('button', { name: /Presente/ });
    await user.click(presente);
    expect(secao()).toHaveTextContent(/Ainda cabem\s*R\$\s1\.850,00/);
    expect(presente).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/^Presente: Cabe\. Ainda sobram/)).toHaveAttribute('role', 'status');
    await user.click(presente);
    expect(secao()).toHaveTextContent(/Ainda cabem\s*R\$\s2\.100,00/);
  });

  it('acima do limite, diz com palavras que não cabe e quanto passou', async () => {
    const user = abrir();
    await user.click(screen.getByRole('button', { name: /Geladeira/ }));
    expect(secao()).toHaveTextContent(/Não cabe\. Passa do limite em\s*R\$\s300,00/);
    expect(secao()).not.toHaveTextContent('Ainda cabem');
  });

  it('o gasto entra na conta de quem paga, sem mudar o que sobra', async () => {
    const user = abrir();
    fireEvent.change(screen.getByRole('slider', { name: 'Valor do gasto' }), { target: { value: '100' } });
    expect(screen.getByText(/^Ana R\$\s2\.874,30$/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Beto' }));
    expect(screen.getByText(/^Ana R\$\s2\.774,30$/)).toBeInTheDocument();
    expect(screen.getByText(/^Beto R\$\s2\.087,70$/)).toBeInTheDocument();
    expect(secao()).toHaveTextContent(/Ainda cabem\s*R\$\s2\.000,00/);
  });

  it('quem usa leitor de tela ouve o resultado enquanto arrasta', () => {
    abrir();
    const valor = screen.getByRole('slider', { name: 'Valor do gasto' });
    fireEvent.change(valor, { target: { value: '2600' } });
    expect(valor.getAttribute('aria-valuetext')).toMatch(/2\.600,00\. Não cabe: passa R\$\s500,00/);
  });

  it('o resultado, o mês e as sugestões ficam em sequência: no celular, tocar em um gasto mostra o efeito nos dois', () => {
    abrir();
    const vemAntes = (a, b) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    const resultado = screen.getByText('Ainda cabem');
    const mes = screen.getByRole('heading', { name: 'Março' });
    const sugestoes = screen.getByRole('group', { name: 'Sugestões de gasto' });
    expect(vemAntes(resultado, mes)).toBe(true);
    expect(vemAntes(mes, sugestoes)).toBe(true);
    expect(screen.getByRole('button', { name: /^Geladeira, R\$\s2\.400$/ })).toBeInTheDocument();
  });
});
