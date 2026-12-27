// Componente: MetaInvestimentoCard
// Responsabilidade: Indicador da meta de investimento mensal — compara o aportado no mês
//   com a sugestão (renda × percentual) usando semântica de cores INVERTIDA: abaixo do
//   alvo = vermelho/"falta investir"; no/acima = verde/elogio; renda não configurada = neutro + CTA.
// Depende de: styled-components

import React from 'react';
import styled, { css, keyframes } from 'styled-components';
import { AlertTriangle, Sparkles } from 'lucide-react';
import AvisoFalha from '../ui/AvisoFalha';
import { EASE_CSS } from '../../motion/tokens';

const Panel = styled.div`
  background: var(--dash-surface); padding: 1.5rem; border-radius: 1rem;
  border: 1px solid var(--dash-border); box-shadow: var(--dash-soft-shadow);
`;
const PanelHeader = styled.div`
  display: flex; align-items: center; justify-content: space-between;
  margin-bottom: 1.25rem; width: 100%;
  h3 { font-size: 0.95rem; font-weight: 700; color: var(--dash-heading); letter-spacing: -0.01em; }
`;

// ── Helpers ─────────────────────────────────────────────────────────────────────
/** Formata um número como moeda BRL, arredondando antes para evitar floats crus. */
const fmtMoeda = (v) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
    .format(Math.round((Number(v) || 0) * 100) / 100);

// ── Styled ──────────────────────────────────────────────────────────────────────
// As cores de status vivem como CSS variables locais no root do card (mesmo padrão do
// projeto, que declara variáveis em containers raiz) para não espalhar hex pelo JSX.
// 'verde' reaproveita o azul-positivo do app (--dash-primary); 'vermelho' reaproveita
// as variáveis de perigo (--dash-danger-*); 'neutro' usa o cinza de borda/muted.
const Card = styled(Panel)`
  display: flex; flex-direction: column;
  --meta-accent: ${p =>
    p.$state === 'verde' ? 'var(--dash-primary)'
    : p.$state === 'vermelho' ? '#ef4444'
    : 'var(--dash-muted)'};
  --meta-soft: ${p =>
    p.$state === 'verde' ? 'var(--dash-primary-soft)'
    : p.$state === 'vermelho' ? 'var(--dash-danger-soft)'
    : 'var(--dash-surface-muted)'};
  --meta-border: ${p =>
    p.$state === 'verde' ? 'var(--dash-border-strong)'
    : p.$state === 'vermelho' ? 'var(--dash-danger-border)'
    : 'var(--dash-border)'};
`;

const Values = styled.div`
  display: flex; align-items: baseline; gap: 0.4rem; margin-bottom: 0.85rem;
  strong { font-size: 1.6rem; font-weight: 700; color: var(--dash-heading); line-height: 1; letter-spacing: -0.02em; }
  span   { font-size: 0.8rem; color: var(--dash-muted); }
`;

const Track = styled.div`
  height: 0.5rem; background: var(--dash-border); border-radius: 999px; overflow: hidden;
`;
// Barra de progresso é `scaleX`, nunca `width`: `width` força layout a cada quadro,
// `scaleX` roda no compositor. Regra de performance da fundação de movimento.
const Fill = styled.div`
  height: 100%; width: 100%; border-radius: 999px;
  transform-origin: left center;
  transform: scaleX(${p => Math.min(Math.max(p.$pct, 0), 100) / 100});
  background: var(--meta-accent);
  transition: transform 0.42s ${EASE_CSS.out};
  @media (prefers-reduced-motion: reduce) { transition: none; }
`;

// Celebração de meta batida: um pop curto na entrada da mensagem. Nada de confete —
// num app de dinheiro, parque de diversões corrói confiança.
const celebrar = keyframes`
  from { opacity: 0; transform: scale(0.96); }
  to   { opacity: 1; transform: scale(1); }
`;

const Message = styled.div`
  margin-top: 0.875rem; padding: 0.6rem 0.85rem; border-radius: 0.625rem;
  background: var(--meta-soft); border: 1px solid var(--meta-border);
  display: flex; align-items: center; gap: 0.5rem;
  font-size: 0.8rem; font-weight: 600; color: var(--meta-accent);
  ${p => p.$celebra && css`animation: ${celebrar} 0.26s ${EASE_CSS.out} both;`}
  @media (prefers-reduced-motion: reduce) { animation: none; }
`;

const CtaButton = styled.button`
  margin-top: 0.875rem; padding: 0.6rem 1rem; border-radius: 0.625rem;
  border: 1px solid var(--dash-border-strong); cursor: pointer; font-family: inherit;
  font-size: 0.82rem; font-weight: 700; color: var(--dash-primary);
  background: var(--dash-primary-soft); transition: filter 0.15s;
  &:hover { filter: brightness(1.06); }
`;

const NeutralHint = styled.p`
  font-size: 0.8rem; color: var(--dash-muted); line-height: 1.5;
`;

// ── Componente ────────────────────────────────────────────────────────────────
/**
 * Cartão da meta de investimento mensal (semântica de cores invertida — RM-4).
 *
 * @param {number}   aportadoNoMes      - Aporte líquido do mês (utils/aportes.somarAportes).
 * @param {number}   sugestaoMensal     - Alvo de aporte do mês (renda × percentual). 0 = renda não configurada.
 * @param {Function} [onConfigurarRenda] - Callback do CTA exibido no estado neutro (renda não configurada).
 */
export default function MetaInvestimentoCard({
  aportadoNoMes = 0, sugestaoMensal = 0, onConfigurarRenda, falhou = false, onTentarDeNovo,
}) {
  const semDados = sugestaoMensal === null || aportadoNoMes === null;
  const aportado = Number(aportadoNoMes) || 0;
  const sugestao = Number(sugestaoMensal) || 0;

  const configurada = !semDados && sugestao > 0;
  const atingiu = configurada && aportado >= sugestao;
  const state = !configurada ? 'neutro' : atingiu ? 'verde' : 'vermelho';
  const pct = configurada ? (aportado / sugestao) * 100 : 0;
  const falta = Math.max(0, Math.round((sugestao - aportado) * 100) / 100);

  return (
    <Card $state={state} data-state={state}>
      <PanelHeader><h3>Meta de Investimento</h3></PanelHeader>

      {semDados ? (
        // Sem a resposta do servidor não dá para dizer que a renda não foi informada nem que o aporte é zero.
        falhou
          ? <AvisoFalha onTentar={onTentarDeNovo}>Não foi possível carregar sua meta.</AvisoFalha>
          : <NeutralHint>Carregando sua meta…</NeutralHint>
      ) : !configurada ? (
        <>
          <NeutralHint>
            Defina sua renda mensal para receber uma meta de quanto investir por mês.
          </NeutralHint>
          <CtaButton type="button" onClick={onConfigurarRenda}>
            Informe sua renda
          </CtaButton>
        </>
      ) : (
        <>
          <Values>
            <strong>{fmtMoeda(aportado)}</strong>
            <span>de {fmtMoeda(sugestao)} sugeridos no mês</span>
          </Values>
          <Track><Fill $pct={pct} /></Track>
          <Message $celebra={atingiu}>
            {atingiu ? <Sparkles size={14} /> : <AlertTriangle size={14} />}
            {atingiu
              ? 'Meta de investimento batida neste mês. Continue assim!'
              : `Faltam ${fmtMoeda(falta)} para sua meta de investir.`}
          </Message>
        </>
      )}
    </Card>
  );
}
