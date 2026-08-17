// Componente: CofrinhoCard
// Responsabilidade: cartão de uma meta de poupança — saldo, progresso que enche na
//   entrada, prazo e ação de movimentar. Cofrinho concluído tem tratamento distinto.
// Depende de: motion/react (mola do progresso), investimentosStyles, investimentosUtils

import React from 'react';
import styled from 'styled-components';
import { motion } from 'motion/react';
import { CheckCircle, Edit2, Plus } from 'lucide-react';
import { ProgressTrack } from './investimentosStyles';
import { DUR_CSS, EASE_CSS, SPRING } from '../../motion/tokens';
import { useReducedMotion } from '../../motion/useReducedMotion';
import { fmt, fmtPct, mesesRestantes, progressoCofrinho } from './investimentosUtils';

/** Azul de conclusão — mesma cor que o app usa para "positivo". */
const COR_CONCLUIDO = '#60a5fa';

// ─────────────────────────────────────────────────────────────
// STYLED
// ─────────────────────────────────────────────────────────────

const Card = styled.div`
  position: relative; padding: 1.1rem; border-radius: 0.9rem;
  background: var(--dash-surface-muted);
  border: 1px solid ${p => (p.$concluido ? `${COR_CONCLUIDO}66` : 'var(--dash-border)')};
  box-shadow: ${p => (p.$concluido ? `0 0 0 1px ${COR_CONCLUIDO}22, var(--dash-soft-shadow)` : 'none')};
  transition: transform ${DUR_CSS.fast} ${EASE_CSS.out},
              border-color ${DUR_CSS.fast} ${EASE_CSS.out},
              box-shadow ${DUR_CSS.fast} ${EASE_CSS.out};
  &:hover, &:focus-within {
    transform: translateY(-3px);
    border-color: ${p => (p.$concluido ? COR_CONCLUIDO : 'var(--dash-border-strong)')};
    box-shadow: var(--dash-shadow);
  }
  @media (prefers-reduced-motion: reduce) { transition: none; &:hover, &:focus-within { transform: none; } }
`;

const TopRow = styled.div`
  display: flex; align-items: flex-start; justify-content: space-between;
  gap: 0.5rem; margin-bottom: 0.75rem;
`;

const Emoji = styled.div`
  width: 2.8rem; height: 2.8rem; border-radius: 0.75rem;
  display: grid; place-items: center; font-size: 1.4rem;
  background: ${p => `${p.$cor}22`};
  box-shadow: inset 0 0 0 1px ${p => `${p.$cor}44`};
`;

const MenuBtn = styled.button`
  background: none; border: none; cursor: pointer; padding: 0.25rem;
  border-radius: 0.35rem; color: var(--dash-muted);
  transition: background ${DUR_CSS.fast} ${EASE_CSS.out}, color ${DUR_CSS.fast} ${EASE_CSS.out};
  &:hover { background: var(--dash-primary-soft); color: var(--dash-primary); }
  &:focus-visible { outline: 2px solid var(--dash-primary); outline-offset: 1px; }
`;

const Nome = styled.strong`
  display: block; font-size: 0.9rem; font-weight: 700; color: var(--dash-heading);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
`;

const Valores = styled.div`
  display: flex; align-items: baseline; gap: 0.3rem; margin: 0.35rem 0 0.6rem;
  flex-wrap: wrap;
  strong { font-size: 1.05rem; font-weight: 700; color: var(--dash-heading); font-variant-numeric: tabular-nums; }
  span   { font-size: 0.75rem; color: var(--dash-muted); }
`;

const Fill = styled(motion.div)`
  height: 100%; width: 100%; border-radius: 999px;
  transform-origin: left center;
  background: ${p => p.$cor};
`;

const Rodape = styled.div`
  display: flex; align-items: center; justify-content: space-between;
  gap: 0.5rem; margin-top: 0.65rem;
`;

const Info = styled.div`min-width: 0;`;

const InfoLinha = styled.span`
  display: block; font-size: 0.72rem; color: var(--dash-muted);
  strong { color: var(--dash-muted-strong); font-weight: 700; }
`;

const Acao = styled.button`
  display: inline-flex; align-items: center; gap: 0.3rem; flex-shrink: 0;
  padding: 0.38rem 0.72rem; border: none; border-radius: 0.5rem; cursor: pointer;
  font-family: inherit; font-size: 0.72rem; font-weight: 700;
  color: ${p => p.$cor}; background: ${p => `${p.$cor}18`};
  transition: filter ${DUR_CSS.fast} ${EASE_CSS.out}, transform ${DUR_CSS.tap} ${EASE_CSS.out};
  &:hover { filter: brightness(1.12); background: ${p => `${p.$cor}30`}; }
  &:active { transform: scale(0.96); }
  &:focus-visible { outline: 2px solid ${p => p.$cor}; outline-offset: 2px; }
  @media (prefers-reduced-motion: reduce) { transition: none; &:active { transform: none; } }
`;

const BadgeConcluido = styled.div`
  position: absolute; top: 0.5rem; right: 0.5rem;
  display: inline-flex; align-items: center; gap: 0.2rem;
  padding: 0.15rem 0.45rem; border-radius: 999px;
  font-size: 0.65rem; font-weight: 700;
  color: ${COR_CONCLUIDO}; background: ${COR_CONCLUIDO}22;
`;

// ─────────────────────────────────────────────────────────────
// COMPONENTE
// ─────────────────────────────────────────────────────────────

/**
 * Cartão de cofrinho.
 *
 * @param {object}   cofrinho - `{ id, nome, icone, cor, meta, atual, prazo }`
 * @param {Function} onEditar
 * @param {Function} onMovimentar
 */
export default function CofrinhoCard({ cofrinho, onEditar, onMovimentar }) {
  const reduzido = useReducedMotion();

  // Saldo de cofrinho **nunca** é exibido negativo — nem no número, nem na barra.
  const saldo = Math.max(0, Number(cofrinho.atual) || 0);
  const progresso = progressoCofrinho(saldo, cofrinho.meta);
  const concluido = progresso >= 100;
  const cor = concluido ? COR_CONCLUIDO : cofrinho.cor;
  const meses = mesesRestantes(cofrinho.prazo);

  return (
    <Card $concluido={concluido} data-concluido={concluido ? 'sim' : 'nao'}>
      {concluido && (
        <BadgeConcluido>
          <CheckCircle size={10} aria-hidden="true" /> Concluído
        </BadgeConcluido>
      )}

      <TopRow>
        <Emoji $cor={cor} aria-hidden="true">{cofrinho.icone}</Emoji>
        <MenuBtn
          type="button"
          onClick={() => onEditar?.(cofrinho)}
          title="Editar"
          aria-label={`Editar ${cofrinho.nome}`}
        >
          <Edit2 size={14} aria-hidden="true" />
        </MenuBtn>
      </TopRow>

      <Nome>{cofrinho.nome}</Nome>

      <Valores>
        <strong>{fmt(saldo)}</strong>
        <span>de {fmt(cofrinho.meta)}</span>
      </Valores>

      <ProgressTrack>
        <Fill
          $cor={cor}
          // Enche na entrada com mola; `scaleX` porque `width` força layout por quadro.
          initial={reduzido ? false : { scaleX: 0 }}
          animate={{ scaleX: Math.min(progresso, 100) / 100 }}
          transition={reduzido ? { duration: 0 } : SPRING.soft}
        />
      </ProgressTrack>

      <Rodape>
        <Info>
          <InfoLinha><strong>{fmtPct(Math.min(progresso, 100))}</strong></InfoLinha>
          {meses !== null && (
            <InfoLinha>{meses > 0 ? `${meses}m restantes` : '⚠ prazo encerrado'}</InfoLinha>
          )}
        </Info>
        <Acao
          type="button"
          $cor={cor}
          onClick={() => onMovimentar?.(cofrinho)}
          aria-label={`Movimentar ${cofrinho.nome}`}
        >
          <Plus size={11} aria-hidden="true" /> Depositar
        </Acao>
      </Rodape>
    </Card>
  );
}
