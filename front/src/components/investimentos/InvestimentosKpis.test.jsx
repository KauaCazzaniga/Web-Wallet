// Testes: InvestimentosKpis
// Domínio: Investment — leitura do patrimônio no topo da aba.
// Cobre as regras de leitura (patrimônio, variação contra o mês anterior, sequência de
// aportes derivada do ledger), não quadros de animação.
// Rodar: vitest run (npm run test em front/)

import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import InvestimentosKpis from './InvestimentosKpis';

const evolucao = [
  { competencia: '2026-06', mes: 'jun 26', aporte: 100, patrimonio: 1000 },
  { competencia: '2026-07', mes: 'jul 26', aporte: 200, patrimonio: 1200 },
  { competencia: '2026-08', mes: 'ago 26', aporte: 300, patrimonio: 1500 },
];

// Janela cheia do ledger (6 meses): os três primeiros sem aporte, os três últimos com —
// sequência de 3 meses sem saturar a janela.
const aportes = [
  { competencia: '2026-03', aporte: 0 },
  { competencia: '2026-04', aporte: 0 },
  { competencia: '2026-05', aporte: 0 },
  { competencia: '2026-06', aporte: 100 },
  { competencia: '2026-07', aporte: 200 },
  { competencia: '2026-08', aporte: 300 },
];

describe('InvestimentosKpis — hero patrimonial', () => {
  it('exibe o patrimônio total', () => {
    render(<InvestimentosKpis patrimonioTotal={1500} evolucao={evolucao} aportesPorMes={aportes} />);
    expect(screen.getByText('R$ 1.500,00')).toBeInTheDocument();
  });

  it('exibe o valor exato quando não há contagem de entrada', () => {
    // Regressão: sem gatilho de scroll a contagem é desligada com duração 0, e a divisão
    // por zero do interpolador chegou a renderizar "-R$ ∞" no lugar do patrimônio.
    const { rerender } = render(
      <InvestimentosKpis patrimonioTotal={1500} evolucao={evolucao} aportesPorMes={aportes} />,
    );

    rerender(<InvestimentosKpis patrimonioTotal={2000} evolucao={evolucao} aportesPorMes={aportes} />);

    expect(screen.getByText('R$ 2.000,00')).toBeInTheDocument();
    expect(screen.queryByText(/∞|NaN/)).not.toBeInTheDocument();
  });

  it('mostra a variação do patrimônio contra o mês anterior', () => {
    // 1200 → 1500 = +25%. Mesma regra do gráfico de evolução (utils/aportes).
    render(<InvestimentosKpis patrimonioTotal={1500} evolucao={evolucao} aportesPorMes={aportes} />);
    expect(screen.getByText(/\+25,0% vs\. mês anterior/)).toBeInTheDocument();
  });

  it('marca a direção da variação para a semântica de cor', () => {
    const { container } = render(
      <InvestimentosKpis patrimonioTotal={900} aportesPorMes={aportes} evolucao={[
        { competencia: '2026-07', mes: 'jul 26', aporte: 0, patrimonio: 1000 },
        { competencia: '2026-08', mes: 'ago 26', aporte: 0, patrimonio: 900 },
      ]} />,
    );
    expect(container.querySelector('[data-variacao]')).toHaveAttribute('data-variacao', 'down');
  });

  it('não inventa variação sem base de comparação', () => {
    render(<InvestimentosKpis patrimonioTotal={1000} evolucao={[evolucao[0]]} aportesPorMes={aportes} />);
    expect(screen.getByText('sem base de comparação')).toBeInTheDocument();
  });
});

describe('InvestimentosKpis — sequência de aportes', () => {
  it('mostra os meses seguidos aportando', () => {
    render(<InvestimentosKpis patrimonioTotal={1500} evolucao={evolucao} aportesPorMes={aportes} />);
    expect(screen.getByText('3 meses seguidos')).toBeInTheDocument();
  });

  it('satura a contagem no tamanho da janela do ledger', () => {
    const janelaCheia = ['2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08']
      .map(competencia => ({ competencia, aporte: 100 }));
    render(<InvestimentosKpis patrimonioTotal={600} evolucao={evolucao} aportesPorMes={janelaCheia} />);
    expect(screen.getByText('6+ meses seguidos')).toBeInTheDocument();
  });

  it('convida a começar quando não há aporte no histórico', () => {
    render(<InvestimentosKpis patrimonioTotal={0} evolucao={[]} aportesPorMes={[{ competencia: '2026-08', aporte: 0 }]} />);
    expect(screen.getByText('Comece sua sequência')).toBeInTheDocument();
  });

  it('avisa quando a sequência está em risco no mês corrente', () => {
    render(<InvestimentosKpis patrimonioTotal={300} evolucao={evolucao} aportesPorMes={[
      { competencia: '2026-07', aporte: 200 },
      { competencia: '2026-08', aporte: 0 },
    ]} />);
    expect(screen.getByText(/Aporte neste mês para não perder a sequência/)).toBeInTheDocument();
  });
});

describe('InvestimentosKpis — faixa de indicadores', () => {
  it('exibe o aporte do mês vindo do ledger', () => {
    render(<InvestimentosKpis patrimonioTotal={1500} aporteMes={300} evolucao={evolucao} aportesPorMes={aportes} />);
    expect(screen.getByText('R$ 300,00')).toBeInTheDocument();
  });

  it('mostra traço quando não houve aporte no mês', () => {
    render(<InvestimentosKpis patrimonioTotal={1500} aporteMes={0} evolucao={evolucao} aportesPorMes={aportes} />);
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });

  it('concorda o texto de cofrinhos no singular', () => {
    render(<InvestimentosKpis patrimonioTotal={500} totalCofrinhos={500} qtdCofrinhos={1} evolucao={evolucao} aportesPorMes={aportes} />);
    expect(screen.getByText('1 cofrinho ativo')).toBeInTheDocument();
  });

  it('concorda o texto de cofrinhos no plural', () => {
    render(<InvestimentosKpis patrimonioTotal={500} totalCofrinhos={500} qtdCofrinhos={3} evolucao={evolucao} aportesPorMes={aportes} />);
    expect(screen.getByText('3 cofrinhos ativos')).toBeInTheDocument();
  });
});
