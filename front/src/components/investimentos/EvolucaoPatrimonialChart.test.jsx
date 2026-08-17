// Testes: EvolucaoPatrimonialChart
// Domínio: Investment — leitura da evolução patrimonial derivada do ledger.
// Foca no que o componente promete ao usuário: a leitura mostra o mês mais recente em
// repouso, a variação compara com o mês anterior e o seletor de métrica controla o que
// é exibido. O SVG do recharts não renderiza em jsdom sem dimensões, então as asserções
// são sobre o cabeçalho de leitura e os controles — não sobre o desenho.
// Rodar: vitest run (npm run test em front/)

import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import EvolucaoPatrimonialChart from './EvolucaoPatrimonialChart';

const serie = [
  { competencia: '2026-06', mes: 'jun 26', aporte: 100, patrimonio: 1000 },
  { competencia: '2026-07', mes: 'jul 26', aporte: 200, patrimonio: 1200 },
  { competencia: '2026-08', mes: 'ago 26', aporte: 300, patrimonio: 1500 },
];

/**
 * Devolve a célula da região de leitura cujo rótulo é `label`. Escopa pela região porque
 * "Patrimônio" também é o nome de um botão do seletor de métrica.
 */
const celula = (label) => {
  const leitura = screen.getByRole('group', { name: 'Leitura do mês' });
  return within(leitura).getByText(label).closest('div');
};

describe('EvolucaoPatrimonialChart — leitura em repouso', () => {
  it('mostra o mês mais recente quando não há hover', () => {
    render(<EvolucaoPatrimonialChart dados={serie} />);
    expect(within(celula('Patrimônio')).getByText('R$ 1.500,00')).toBeInTheDocument();
  });

  it('mostra o aporte do mês mais recente', () => {
    render(<EvolucaoPatrimonialChart dados={serie} />);
    expect(within(celula('Aporte no mês')).getByText('R$ 300,00')).toBeInTheDocument();
  });

  it('calcula a variação contra o mês anterior', () => {
    // 1200 → 1500 = +25%.
    render(<EvolucaoPatrimonialChart dados={serie} />);
    expect(within(celula('Variação')).getByText(/\+25,0%/)).toBeInTheDocument();
  });

  it('mostra traço na variação quando não há mês anterior', () => {
    render(<EvolucaoPatrimonialChart dados={[serie[0]]} />);
    expect(within(celula('Variação')).getByText('—')).toBeInTheDocument();
  });

  it('mostra traço quando o patrimônio anterior é zero (sem base de comparação)', () => {
    render(<EvolucaoPatrimonialChart dados={[
      { competencia: '2026-07', mes: 'jul 26', aporte: 0, patrimonio: 0 },
      { competencia: '2026-08', mes: 'ago 26', aporte: 500, patrimonio: 500 },
    ]} />);
    expect(within(celula('Variação')).getByText('—')).toBeInTheDocument();
  });
});

describe('EvolucaoPatrimonialChart — seletor de métrica', () => {
  it('começa em "Ambos" com as duas séries na legenda', () => {
    render(<EvolucaoPatrimonialChart dados={serie} />);
    expect(screen.getByRole('button', { name: 'Ambos' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Patrimônio acumulado')).toBeInTheDocument();
    expect(screen.getByText(/Aporte do mês/)).toBeInTheDocument();
  });

  it('em "Patrimônio" esconde a série de aportes', async () => {
    const user = userEvent.setup();
    render(<EvolucaoPatrimonialChart dados={serie} />);

    await user.click(screen.getByRole('button', { name: 'Patrimônio' }));

    expect(screen.getByText('Patrimônio acumulado')).toBeInTheDocument();
    expect(screen.queryByText(/Aporte do mês \(escala própria\)/)).not.toBeInTheDocument();
  });

  it('em "Aportes" esconde a série de patrimônio', async () => {
    const user = userEvent.setup();
    render(<EvolucaoPatrimonialChart dados={serie} />);

    await user.click(screen.getByRole('button', { name: 'Aportes' }));

    expect(screen.queryByText('Patrimônio acumulado')).not.toBeInTheDocument();
    expect(screen.getByText(/Aporte do mês/)).toBeInTheDocument();
  });
});

describe('EvolucaoPatrimonialChart — estado vazio', () => {
  it('convida a registrar um aporte quando não há série', () => {
    render(<EvolucaoPatrimonialChart dados={[]} />);
    expect(screen.getByText(/Sem aportes registrados ainda/)).toBeInTheDocument();
  });

  it('não renderiza o seletor de métrica sem dados', () => {
    render(<EvolucaoPatrimonialChart dados={[]} />);
    expect(screen.queryByRole('button', { name: 'Ambos' })).not.toBeInTheDocument();
  });

  it('não quebra quando `dados` não é informado', () => {
    render(<EvolucaoPatrimonialChart />);
    expect(screen.getByText(/Sem aportes registrados ainda/)).toBeInTheDocument();
  });
});
