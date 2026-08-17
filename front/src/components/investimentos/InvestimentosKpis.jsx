// Componente: InvestimentosKpis
// Responsabilidade: hero patrimonial (número grande com contagem na entrada, variação
//   contra o mês anterior, sequência de aportes e silhueta) + faixa secundária de
//   indicadores (aporte do mês, rendimento acumulado, cofrinhos).
// Depende de: motion/Reveal, motion/tokens, motion/useReducedMotion, motion/useEntradaNoViewport,
//   hooks/useCountUp, utils/aportes (variação e sequência — regras puras compartilhadas)

import React from 'react';
import styled from 'styled-components';
import { TrendingUp, TrendingDown, Minus, ArrowUpCircle, Target, Flame } from 'lucide-react';
import Reveal from '../../motion/Reveal';
import { DUR_CSS, EASE_CSS } from '../../motion/tokens';
import { useReducedMotion } from '../../motion/useReducedMotion';
import { useEntradaNoViewport } from '../../motion/useEntradaNoViewport';
import { useCountUp } from '../../hooks/useCountUp';
import { variacaoUltimoMes, sequenciaDeAportes } from '../../utils/aportes';
import { fmt, fmtMesAno } from './investimentosUtils';
import Sparkline from './Sparkline';

// Duração da contagem do hero. Fica aqui (e não em tokens) porque não é transição de
// interface: é o tempo de leitura de um número, calibrado para caber numa piscada de olho.
const DURACAO_CONTAGEM = 800;

// ─────────────────────────────────────────────────────────────
// STYLED
// ─────────────────────────────────────────────────────────────

const Bloco = styled.div`
  display: flex; flex-direction: column; gap: 1rem;
`;

const Hero = styled.div`
  position: relative; overflow: hidden;
  padding: 1.75rem; border-radius: 1.1rem;
  background: linear-gradient(135deg, #1e3a8a 0%, #2563eb 52%, #60a5fa 100%);
  box-shadow: 0 22px 44px rgba(37, 99, 235, 0.32);
  color: #fff;
  display: grid; gap: 1.25rem;
  grid-template-columns: 1fr;
  @media (min-width: 680px) { grid-template-columns: 1fr minmax(140px, 220px); align-items: center; }
  @media (max-width: 600px) { padding: 1.35rem; }

  /* Brilho de canto: profundidade sem custo de animação. */
  &::after {
    content: ''; position: absolute; inset: 0; pointer-events: none;
    background: radial-gradient(ellipse 60% 90% at 88% 8%, rgba(255,255,255,0.22), transparent 60%);
  }
  > * { position: relative; }
`;

const HeroLabel = styled.p`
  font-size: 0.72rem; font-weight: 700; text-transform: uppercase;
  letter-spacing: 0.08em; color: rgba(255, 255, 255, 0.78);
`;

const HeroValor = styled.strong`
  display: block; margin: 0.45rem 0 0.85rem;
  font-size: clamp(1.9rem, 6vw, 2.9rem); font-weight: 700; line-height: 1;
  letter-spacing: -0.03em; font-variant-numeric: tabular-nums;
`;

const Chips = styled.div`
  display: flex; flex-wrap: wrap; gap: 0.5rem;
`;

const Chip = styled.span`
  display: inline-flex; align-items: center; gap: 0.35rem;
  padding: 0.32rem 0.7rem; border-radius: 999px;
  font-size: 0.76rem; font-weight: 700; line-height: 1.2;
  background: rgba(255, 255, 255, 0.16);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.22);
  color: ${p =>
    p.$dir === 'up' ? '#bbf7d0'
    : p.$dir === 'down' ? '#fecaca'
    : '#ffffff'};
`;

const ChipNota = styled.small`
  display: block; margin-top: 0.5rem;
  font-size: 0.72rem; color: rgba(255, 255, 255, 0.72);
`;

const HeroGrafico = styled.div`
  color: rgba(255, 255, 255, 0.92);
  @media (max-width: 679px) { display: none; }
`;

const Faixa = styled.div`
  display: grid; gap: 1rem;
  grid-template-columns: repeat(3, 1fr);
  @media (max-width: 700px) { grid-template-columns: 1fr; }
`;

const Indicador = styled.div`
  background: var(--dash-surface); padding: 1.1rem 1.25rem; border-radius: 0.875rem;
  border: 1px solid var(--dash-border); box-shadow: var(--dash-soft-shadow);
  transition: transform ${DUR_CSS.fast} ${EASE_CSS.out},
              border-color ${DUR_CSS.fast} ${EASE_CSS.out},
              box-shadow ${DUR_CSS.fast} ${EASE_CSS.out};
  &:hover {
    transform: translateY(-2px);
    border-color: var(--dash-border-strong);
    box-shadow: var(--dash-shadow);
  }
  @media (prefers-reduced-motion: reduce) { transition: none; &:hover { transform: none; } }
`;

const IndicadorLabel = styled.div`
  display: flex; align-items: center; justify-content: space-between; gap: 0.5rem;
  font-size: 0.7rem; font-weight: 600; text-transform: uppercase;
  letter-spacing: 0.05em; color: var(--dash-muted); margin-bottom: 0.55rem;
`;

const IndicadorIcone = styled.span`
  display: inline-flex; padding: 0.3rem; border-radius: 0.45rem;
  background: var(--dash-primary-soft); color: var(--dash-primary);
`;

const IndicadorValor = styled.p`
  font-size: 1.45rem; font-weight: 700; line-height: 1; letter-spacing: -0.02em;
  color: ${p => p.$destaque || 'var(--dash-heading)'};
  font-variant-numeric: tabular-nums;
`;

const IndicadorSub = styled.span`
  display: block; margin-top: 0.38rem; font-size: 0.75rem; color: var(--dash-muted);
`;

// ─────────────────────────────────────────────────────────────
// COMPONENTE
// ─────────────────────────────────────────────────────────────

/**
 * Hero patrimonial + faixa de indicadores da aba Investimentos.
 *
 * @param {number} patrimonioTotal - investimentos (com rendimento) + cofrinhos
 * @param {number} aporteMes       - aporte líquido da competência corrente (ledger)
 * @param {number} rendimentoTotal - rendimento acumulado dos ativos
 * @param {number} totalCofrinhos  - soma dos saldos de cofrinho
 * @param {number} qtdCofrinhos    - quantidade de cofrinhos ativos
 * @param {Array}  evolucao        - série de `derivarEvolucaoAportes` (variação + silhueta)
 * @param {Array}  aportesPorMes   - série do ledger `[{ competencia, aporte }]` (sequência)
 */
export default function InvestimentosKpis({
  patrimonioTotal = 0,
  aporteMes = 0,
  rendimentoTotal = 0,
  totalCofrinhos = 0,
  qtdCofrinhos = 0,
  evolucao = [],
  aportesPorMes = [],
}) {
  const reduzido = useReducedMotion();
  const { ref, visivel, animavel } = useEntradaNoViewport({ amount: 0.25 });

  // Contagem de entrada só existe onde há gatilho de scroll e o usuário aceita movimento.
  // O alvo é derivado da visibilidade, sem efeito: sem observador `visivel` já nasce true,
  // então o número entra pronto em vez de contar a partir de zero fora da tela.
  const contarNaEntrada = animavel && !reduzido;
  const alvo = visivel ? patrimonioTotal : 0;
  const animado = useCountUp(alvo, contarNaEntrada ? DURACAO_CONTAGEM : 0);
  // Sem contagem o número exibido é o valor exato, sem passar pelo interpolador — o hero
  // mostra dinheiro, e um valor intermediário (ou não-finito) aqui é defeito visível.
  const valorExibido = contarNaEntrada ? animado : patrimonioTotal;

  const variacao = variacaoUltimoMes(evolucao);
  const direcao = variacao == null ? 'flat' : variacao > 0 ? 'up' : variacao < 0 ? 'down' : 'flat';
  const IconeVariacao = direcao === 'up' ? TrendingUp : direcao === 'down' ? TrendingDown : Minus;

  const sequencia = sequenciaDeAportes(aportesPorMes);
  const rotuloSequencia = sequencia.meses === 0
    ? 'Comece sua sequência'
    : `${sequencia.meses}${sequencia.saturada ? '+' : ''} ${sequencia.meses === 1 ? 'mês' : 'meses'} seguidos`;

  const silhueta = evolucao.map(ponto => ponto.patrimonio);

  return (
    <Bloco>
      <Reveal>
        <Hero ref={ref} data-variacao={direcao} data-sequencia={sequencia.meses}>
          <div>
            <HeroLabel>Patrimônio total</HeroLabel>
            <HeroValor>{fmt(valorExibido)}</HeroValor>

            <Chips>
              <Chip $dir={direcao}>
                <IconeVariacao size={13} aria-hidden="true" />
                {variacao == null
                  ? 'sem base de comparação'
                  : `${variacao > 0 ? '+' : ''}${variacao.toFixed(1).replace('.', ',')}% vs. mês anterior`}
              </Chip>
              <Chip>
                <Flame size={13} aria-hidden="true" />
                {rotuloSequencia}
              </Chip>
            </Chips>

            {sequencia.emRisco && (
              <ChipNota>Aporte neste mês para não perder a sequência.</ChipNota>
            )}
          </div>

          <HeroGrafico>
            <Sparkline valores={silhueta} largura={220} altura={56} />
          </HeroGrafico>
        </Hero>
      </Reveal>

      <Faixa>
        <Reveal index={1}>
          <Indicador>
            <IndicadorLabel>
              Aporte do mês
              <IndicadorIcone><ArrowUpCircle size={15} aria-hidden="true" /></IndicadorIcone>
            </IndicadorLabel>
            <IndicadorValor>{aporteMes > 0 ? fmt(aporteMes) : '—'}</IndicadorValor>
            <IndicadorSub>{fmtMesAno()}</IndicadorSub>
          </Indicador>
        </Reveal>

        <Reveal index={2}>
          <Indicador>
            <IndicadorLabel>
              Rendimento acumulado
              <IndicadorIcone><TrendingUp size={15} aria-hidden="true" /></IndicadorIcone>
            </IndicadorLabel>
            <IndicadorValor $destaque="var(--dash-primary)">
              {rendimentoTotal > 0 ? fmt(rendimentoTotal) : '—'}
            </IndicadorValor>
            <IndicadorSub>em investimentos</IndicadorSub>
          </Indicador>
        </Reveal>

        <Reveal index={3}>
          <Indicador>
            <IndicadorLabel>
              Total em cofrinhos
              <IndicadorIcone><Target size={15} aria-hidden="true" /></IndicadorIcone>
            </IndicadorLabel>
            <IndicadorValor>{fmt(totalCofrinhos)}</IndicadorValor>
            <IndicadorSub>{qtdCofrinhos} cofrinho{qtdCofrinhos === 1 ? '' : 's'} ativo{qtdCofrinhos === 1 ? '' : 's'}</IndicadorSub>
          </Indicador>
        </Reveal>
      </Faixa>
    </Bloco>
  );
}
