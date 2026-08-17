// Componente: EvolucaoPatrimonialChart
// Responsabilidade: Painel de evolução patrimonial da aba Investimentos — série mensal de
//   aportes (ledger) e patrimônio acumulado, com leitura numérica ao vivo do mês sob o
//   cursor, crosshair de varredura e alternância de métrica.
// Depende de: recharts, styled-components, utils/aportes (formato da série)

import React, { useState } from 'react';
import styled, { css, keyframes } from 'styled-components';
import {
  ResponsiveContainer, ComposedChart, Bar, Area,
  XAxis, YAxis, CartesianGrid, Tooltip,
} from 'recharts';
import { TrendingUp, TrendingDown, Minus, Activity } from 'lucide-react';

// ── Helpers ─────────────────────────────────────────────────────────────────────

/** Formata moeda BRL arredondando antes, para nunca renderizar float cru. */
const fmtMoeda = (v) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
    .format(Math.round((Number(v) || 0) * 100) / 100);

/** Abrevia valores no eixo: 6200 → "6,2k". Mantém legível num eixo estreito. */
const fmtEixo = (v) => {
  const n = Number(v) || 0;
  if (Math.abs(n) >= 1000) return `${(n / 1000).toFixed(1).replace('.', ',').replace(',0', '')}k`;
  return String(Math.round(n));
};

/**
 * Variação percentual do patrimônio entre dois pontos da série.
 * Retorna `null` quando não há base de comparação (primeiro mês ou base zero),
 * para a UI mostrar um traço em vez de um "+∞%" sem sentido.
 *
 * @param {number} atual
 * @param {number} anterior
 * @returns {number|null}
 */
function variacaoPercentual(atual, anterior) {
  const base = Number(anterior) || 0;
  if (base <= 0) return null;
  return ((Number(atual) || 0) - base) / base * 100;
}

// ── Métricas disponíveis no seletor ─────────────────────────────────────────────
const METRICAS = [
  { key: 'ambos',      label: 'Ambos' },
  { key: 'patrimonio', label: 'Patrimônio' },
  { key: 'aportes',    label: 'Aportes' },
];

// ── Animações ───────────────────────────────────────────────────────────────────
const traceIn = keyframes`
  from { opacity: 0; transform: translateY(6px); }
  to   { opacity: 1; transform: translateY(0); }
`;
const pulse = keyframes`
  0%, 100% { opacity: 0.55; }
  50%      { opacity: 1; }
`;

// ── Styled ──────────────────────────────────────────────────────────────────────
// Cores do gráfico vivem como variáveis locais no root do painel (mesmo padrão do
// MetaInvestimentoCard) — nenhum hex solto no JSX, e o tema claro/escuro é herdado
// das `--dash-*` declaradas no AppContainer.
const Panel = styled.section`
  background: var(--dash-surface);
  border: 1px solid var(--dash-border);
  border-radius: 0.875rem;
  box-shadow: var(--dash-soft-shadow);
  padding: 1.5rem;
  position: relative;
  overflow: hidden;
  animation: ${traceIn} 0.45s ease both;

  --chart-trace:  var(--dash-primary);
  --chart-deep:   var(--dash-primary-strong);
  --chart-ghost:  var(--dash-primary-soft);
  --chart-up:     #34d399;
  --chart-down:   #f87171;

  /* Malha de fundo discreta: dá textura de instrumento sem competir com o traço. */
  &::before {
    content: '';
    position: absolute; inset: 0;
    background-image:
      linear-gradient(var(--dash-border) 1px, transparent 1px),
      linear-gradient(90deg, var(--dash-border) 1px, transparent 1px);
    background-size: 44px 44px;
    opacity: 0.25;
    pointer-events: none;
    -webkit-mask-image: radial-gradient(ellipse 80% 60% at 50% 0%, #000 20%, transparent 75%);
    mask-image: radial-gradient(ellipse 80% 60% at 50% 0%, #000 20%, transparent 75%);
  }

  > * { position: relative; }
`;

const Head = styled.header`
  display: flex; align-items: flex-start; justify-content: space-between;
  gap: 1rem; flex-wrap: wrap; margin-bottom: 1.25rem;
`;

const Title = styled.div`
  h2 {
    font-size: 1rem; font-weight: 700; color: var(--dash-heading);
    display: flex; align-items: center; gap: 0.45rem;
  }
  h2 svg { color: var(--chart-trace); animation: ${pulse} 2.6s ease-in-out infinite; }
  p { font-size: 0.8rem; color: var(--dash-muted); margin-top: 0.2rem; }
`;

const Switcher = styled.div`
  display: inline-flex; padding: 0.2rem; gap: 0.15rem;
  background: var(--dash-surface-muted);
  border: 1px solid var(--dash-border);
  border-radius: 0.6rem;
`;

const SwitchBtn = styled.button`
  border: none; cursor: pointer; font-family: inherit;
  padding: 0.36rem 0.7rem; border-radius: 0.45rem;
  font-size: 0.72rem; font-weight: 600; letter-spacing: 0.01em;
  transition: background 0.18s ease, color 0.18s ease, box-shadow 0.18s ease;
  background: ${p => (p.$active ? 'var(--chart-ghost)' : 'transparent')};
  color:      ${p => (p.$active ? 'var(--chart-trace)' : 'var(--dash-muted)')};
  box-shadow: ${p => (p.$active ? 'inset 0 0 0 1px var(--dash-border-strong)' : 'none')};
  &:hover { color: var(--chart-trace); }
`;

// Leitura numérica do mês sob o cursor. Substitui o tooltip flutuante: não cobre o
// traço e mantém a posição fixa, então o olho não persegue a caixa pelo gráfico.
const Readout = styled.div`
  display: grid; gap: 0.75rem; margin-bottom: 1rem;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  padding: 0.85rem 1rem;
  background: var(--dash-surface-muted);
  border: 1px solid var(--dash-border);
  border-radius: 0.7rem;
`;

const Cell = styled.div`
  min-width: 0;
  span {
    display: block; font-size: 0.65rem; font-weight: 700;
    text-transform: uppercase; letter-spacing: 0.07em;
    color: var(--dash-muted);
  }
  strong {
    display: block; margin-top: 0.28rem;
    font-size: 1.05rem; font-weight: 700; line-height: 1.15;
    color: var(--dash-heading);
    font-variant-numeric: tabular-nums;
  }
`;

const Delta = styled.strong`
  display: inline-flex !important; align-items: center; gap: 0.28rem;
  color: ${p =>
    p.$dir === 'up' ? 'var(--chart-up)'
    : p.$dir === 'down' ? 'var(--chart-down)'
    : 'var(--dash-muted)'} !important;
`;

const Live = styled.span`
  display: inline-flex !important; align-items: center; gap: 0.3rem;
  color: ${p => (p.$hovering ? 'var(--chart-trace)' : 'var(--dash-muted)')} !important;
  &::before {
    content: ''; width: 5px; height: 5px; border-radius: 50%;
    background: currentColor;
    ${p => !p.$hovering && css`animation: ${pulse} 2s ease-in-out infinite;`}
  }
`;

const ChartWrap = styled.div`
  height: 300px; width: 100%;
  /* O canvas do recharts não deve capturar o cursor fora da área plotada. */
  .recharts-surface { overflow: visible; }
`;

const Empty = styled.div`
  height: 300px; display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 0.6rem;
  color: var(--dash-muted); font-size: 0.85rem; text-align: center;
  svg { opacity: 0.4; }
`;

const Legend = styled.div`
  display: flex; gap: 1.1rem; flex-wrap: wrap;
  margin-top: 0.9rem; font-size: 0.72rem; color: var(--dash-muted);
`;

const LegendItem = styled.span`
  display: inline-flex; align-items: center; gap: 0.4rem;
  &::before {
    content: ''; width: 10px; height: 10px; border-radius: 3px;
    background: ${p => (p.$tipo === 'aporte' ? 'var(--chart-deep)' : 'var(--chart-trace)')};
    opacity: ${p => (p.$tipo === 'aporte' ? 0.75 : 1)};
  }
`;

// ── Componente ──────────────────────────────────────────────────────────────────
/**
 * Painel de evolução patrimonial.
 *
 * @param {Array<{competencia?: string, mes: string, aporte: number, patrimonio: number}>} dados
 *   Série cronológica derivada do ledger (`derivarEvolucaoAportes`).
 * @param {number} [meses] - tamanho da janela, só para o subtítulo.
 */
export default function EvolucaoPatrimonialChart({ dados = [], meses = 6 }) {
  const [metrica, setMetrica] = useState('ambos');
  const [hoverIdx, setHoverIdx] = useState(null);

  const mostraPatrimonio = metrica !== 'aportes';
  const mostraAportes    = metrica !== 'patrimonio';

  // Índice em leitura: o mês sob o cursor ou, em repouso, o mês mais recente.
  const idxAtivo = hoverIdx != null && dados[hoverIdx] ? hoverIdx : dados.length - 1;
  const ponto    = dados[idxAtivo] || null;
  const anterior = idxAtivo > 0 ? dados[idxAtivo - 1] : null;

  const variacao = ponto && anterior
    ? variacaoPercentual(ponto.patrimonio, anterior.patrimonio)
    : null;

  const direcao = variacao == null ? 'flat' : variacao > 0 ? 'up' : variacao < 0 ? 'down' : 'flat';
  const IconeDelta = direcao === 'up' ? TrendingUp : direcao === 'down' ? TrendingDown : Minus;

  // As barras de aporte ganham escala própria e ficam confinadas à faixa inferior do
  // gráfico. No eixo único do patrimônio elas viravam lascas invisíveis (aporte na casa
  // das centenas contra patrimônio na casa dos milhares).
  // Sem useMemo de propósito: a janela tem no máximo 6 pontos e o React Compiler não
  // consegue preservar memoização manual sobre um parâmetro com valor default.
  const maiorAporte = dados.reduce((max, d) => Math.max(max, Number(d.aporte) || 0), 0);
  const dominioAporte = [0, maiorAporte > 0 ? maiorAporte * 2.4 : 1];

  if (dados.length === 0) {
    return (
      <Panel>
        <Head>
          <Title>
            <h2><Activity size={16} /> Evolução Patrimonial</h2>
            <p>Aportes mensais e patrimônio acumulado</p>
          </Title>
        </Head>
        <Empty>
          <Activity size={34} strokeWidth={1.2} />
          <span>Sem aportes registrados ainda.<br />Registre um aporte para ver a evolução aqui.</span>
        </Empty>
      </Panel>
    );
  }

  return (
    <Panel>
      <Head>
        <Title>
          <h2><Activity size={16} /> Evolução Patrimonial</h2>
          <p>Aportes mensais e patrimônio acumulado — últimos {meses} meses</p>
        </Title>
        <Switcher role="group" aria-label="Métrica exibida no gráfico">
          {METRICAS.map(m => (
            <SwitchBtn
              key={m.key}
              type="button"
              $active={metrica === m.key}
              aria-pressed={metrica === m.key}
              onClick={() => setMetrica(m.key)}
            >
              {m.label}
            </SwitchBtn>
          ))}
        </Switcher>
      </Head>

      <Readout role="group" aria-label="Leitura do mês" aria-live="polite">
        <Cell>
          {/* O rótulo diz de ONDE vem a leitura; o valor é sempre o mês. */}
          <Live $hovering={hoverIdx != null}>
            {hoverIdx != null ? 'Selecionado' : 'Mês atual'}
          </Live>
          <strong>{ponto?.mes}</strong>
        </Cell>
        <Cell>
          <span>Patrimônio</span>
          <strong>{fmtMoeda(ponto?.patrimonio)}</strong>
        </Cell>
        <Cell>
          <span>Aporte no mês</span>
          <strong>{fmtMoeda(ponto?.aporte)}</strong>
        </Cell>
        <Cell>
          <span>Variação</span>
          <Delta $dir={direcao}>
            <IconeDelta size={14} />
            {variacao == null ? '—' : `${variacao > 0 ? '+' : ''}${variacao.toFixed(1).replace('.', ',')}%`}
          </Delta>
        </Cell>
      </Readout>

      <ChartWrap>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={dados}
            margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
            onMouseMove={(estado) => {
              const idx = estado?.activeTooltipIndex;
              setHoverIdx(Number.isInteger(idx) ? idx : null);
            }}
            onMouseLeave={() => setHoverIdx(null)}
          >
            <defs>
              {/* Preenchimento com presença real — o rgba(...,0.12) anterior sumia no preto. */}
              <linearGradient id="grad-patrimonio" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%"   stopColor="var(--chart-trace)" stopOpacity="0.42" />
                <stop offset="55%"  stopColor="var(--chart-trace)" stopOpacity="0.12" />
                <stop offset="100%" stopColor="var(--chart-trace)" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="grad-aporte" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%"   stopColor="var(--chart-trace)" stopOpacity="0.9" />
                <stop offset="100%" stopColor="var(--chart-deep)"  stopOpacity="0.35" />
              </linearGradient>
            </defs>

            <CartesianGrid strokeDasharray="2 6" stroke="var(--dash-border)" vertical={false} />

            <XAxis
              dataKey="mes"
              tick={{ fill: 'var(--dash-muted)', fontSize: 11 }}
              axisLine={false} tickLine={false}
              padding={{ left: 10, right: 10 }}
            />
            <YAxis
              yAxisId="patrimonio"
              tick={{ fill: 'var(--dash-muted)', fontSize: 10 }}
              axisLine={false} tickLine={false}
              tickFormatter={v => `R$${fmtEixo(v)}`}
              width={58}
            />
            {/* Eixo do aporte existe só para dar escala às barras — não é desenhado. */}
            <YAxis yAxisId="aporte" hide domain={dominioAporte} />

            <Tooltip
              content={() => null}
              cursor={{
                stroke: 'var(--chart-trace)',
                strokeWidth: 1,
                strokeDasharray: '3 4',
                strokeOpacity: 0.75,
              }}
            />

            {mostraAportes && (
              <Bar
                yAxisId="aporte"
                dataKey="aporte"
                name="Aporte"
                fill="url(#grad-aporte)"
                radius={[5, 5, 2, 2]}
                maxBarSize={34}
                animationDuration={650}
              />
            )}

            {mostraPatrimonio && (
              <Area
                yAxisId="patrimonio"
                type="monotone"
                dataKey="patrimonio"
                name="Patrimônio"
                fill="url(#grad-patrimonio)"
                stroke="var(--chart-trace)"
                strokeWidth={2.5}
                dot={{ r: 3, fill: 'var(--dash-surface)', stroke: 'var(--chart-trace)', strokeWidth: 2 }}
                activeDot={{ r: 6, fill: 'var(--chart-trace)', stroke: 'var(--dash-surface)', strokeWidth: 3 }}
                animationDuration={850}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </ChartWrap>

      <Legend>
        {mostraPatrimonio && <LegendItem $tipo="patrimonio">Patrimônio acumulado</LegendItem>}
        {mostraAportes && <LegendItem $tipo="aporte">Aporte do mês (escala própria)</LegendItem>}
      </Legend>
    </Panel>
  );
}
