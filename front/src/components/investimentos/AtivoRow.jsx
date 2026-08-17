// Componente: AtivoRow
// Responsabilidade: uma linha da carteira — identidade do ativo, saldo, rendimento,
//   participação no total e as ações (aportar / editar / excluir), que só aparecem
//   quando a linha está sob o cursor ou com foco de teclado.
// Depende de: motion/react (mola da barra), investimentosStyles, investimentosUtils

import React, { useState } from 'react';
import styled from 'styled-components';
import { motion } from 'motion/react';
import { ArrowUpCircle, Edit2, Trash2 } from 'lucide-react';
import { IconBtn, ProgressTrack } from './investimentosStyles';
import { DUR_CSS, EASE_CSS, SPRING } from '../../motion/tokens';
import { useReducedMotion } from '../../motion/useReducedMotion';
import { fmt, fmtPct, tipoInfo } from './investimentosUtils';

// ─────────────────────────────────────────────────────────────
// STYLED
// ─────────────────────────────────────────────────────────────

const Linha = styled.div`
  display: grid; gap: 0.35rem 1rem; align-items: center;
  grid-template-columns: auto minmax(0, 1fr) auto auto;
  grid-template-areas: 'badge meta stats acoes' '. barra barra barra';
  padding: 0.95rem 1.1rem;
  background: var(--dash-surface-muted);
  border: 1px solid var(--dash-border); border-radius: 0.8rem;
  /* Hover nunca desloca o layout dos vizinhos: só transform do próprio nó. */
  transition: transform ${DUR_CSS.fast} ${EASE_CSS.out},
              border-color ${DUR_CSS.fast} ${EASE_CSS.out},
              box-shadow ${DUR_CSS.fast} ${EASE_CSS.out};
  &:hover, &:focus-within {
    transform: translateY(-2px);
    border-color: var(--dash-border-strong);
    box-shadow: var(--dash-soft-shadow);
  }
  @media (prefers-reduced-motion: reduce) { transition: none; &:hover, &:focus-within { transform: none; } }

  @media (max-width: 640px) {
    grid-template-columns: auto minmax(0, 1fr) auto;
    grid-template-areas: 'badge meta acoes' 'stats stats stats' 'barra barra barra';
    row-gap: 0.6rem;
  }
`;

const Badge = styled.div`
  grid-area: badge;
  width: 2.8rem; height: 2.8rem; border-radius: 0.8rem;
  display: grid; place-items: center; font-size: 1.2rem; flex-shrink: 0;
  background: ${p => `${p.$cor}22`};
  box-shadow: inset 0 0 0 1px ${p => `${p.$cor}44`};
`;

const Meta = styled.div`grid-area: meta; min-width: 0;`;

const Nome = styled.strong`
  display: block; font-size: 0.92rem; font-weight: 600; color: var(--dash-heading);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
`;

const Tipo = styled.span`
  display: inline-block; margin: 0.2rem 0.4rem 0 0; padding: 0.15rem 0.45rem;
  border-radius: 999px; font-size: 0.7rem; font-weight: 700;
  color: ${p => p.$cor}; background: ${p => `${p.$cor}22`};
`;

const Taxa = styled.span`font-size: 0.75rem; color: var(--dash-muted);`;

const Stats = styled.div`
  grid-area: stats; display: flex; gap: 1.5rem; flex-shrink: 0;
  @media (max-width: 640px) { gap: 1.25rem; }
`;

const Stat = styled.div`
  text-align: right;
  span   { display: block; font-size: 0.66rem; color: var(--dash-muted); text-transform: uppercase; letter-spacing: 0.05em; }
  strong {
    display: block; margin-top: 0.15rem; font-size: 0.95rem; font-weight: 700;
    color: ${p => p.$cor || 'var(--dash-heading)'}; font-variant-numeric: tabular-nums;
  }
  @media (max-width: 640px) { text-align: left; }
`;

const Acoes = styled.div`
  grid-area: acoes; display: flex; gap: 0.3rem; flex-shrink: 0;
  /* As ações existem sempre no DOM (teclado alcança), mas só ficam visíveis quando a
     linha está ativa — hover em CSS, que é mais barato que pagar JS por quadro. */
  opacity: ${p => (p.$revelado ? 1 : 0)};
  transform: translateX(${p => (p.$revelado ? '0' : '6px')});
  transition: opacity ${DUR_CSS.fast} ${EASE_CSS.out}, transform ${DUR_CSS.fast} ${EASE_CSS.out};
  @media (prefers-reduced-motion: reduce) { transition: none; transform: none; }
  /* Em tela de toque não existe hover: as ações ficam sempre visíveis. */
  @media (hover: none) { opacity: 1; transform: none; }
`;

const Barra = styled.div`
  grid-area: barra; display: flex; align-items: center; gap: 0.6rem;
`;

const BarraTrilho = styled(ProgressTrack)`flex: 1; min-width: 0;`;

const BarraFill = styled(motion.div)`
  height: 100%; width: 100%; border-radius: 999px;
  transform-origin: left center;
  background: ${p => p.$cor};
`;

const BarraTexto = styled.span`
  font-size: 0.7rem; font-weight: 600; color: var(--dash-muted);
  font-variant-numeric: tabular-nums; flex-shrink: 0;
`;

// ─────────────────────────────────────────────────────────────
// COMPONENTE
// ─────────────────────────────────────────────────────────────

/**
 * Linha de um ativo da carteira.
 *
 * @param {object}   investimento - `{ id, nome, tipo, taxa, valor, rendimento }`
 * @param {number}   fatia        - participação no total da carteira, em 0..1
 * @param {Function} onAportar
 * @param {Function} onEditar
 * @param {Function} onExcluir
 */
export default function AtivoRow({ investimento, fatia = 0, onAportar, onEditar, onExcluir }) {
  const reduzido = useReducedMotion();
  const [revelado, setRevelado] = useState(false);
  const tipo = tipoInfo(investimento.tipo);

  return (
    <Linha
      data-acoes={revelado ? 'visivel' : 'oculto'}
      onMouseEnter={() => setRevelado(true)}
      onMouseLeave={() => setRevelado(false)}
      onFocus={() => setRevelado(true)}
      onBlur={(evento) => {
        if (!evento.currentTarget.contains(evento.relatedTarget)) setRevelado(false);
      }}
    >
      <Badge $cor={tipo.cor} aria-hidden="true">{tipo.icone}</Badge>

      <Meta>
        <Nome>{investimento.nome}</Nome>
        <div>
          <Tipo $cor={tipo.cor}>{tipo.label}</Tipo>
          <Taxa>{investimento.taxa}</Taxa>
        </div>
      </Meta>

      <Stats>
        <Stat>
          <span>Aportado</span>
          <strong>{fmt(investimento.valor)}</strong>
        </Stat>
        <Stat $cor="var(--dash-primary)">
          <span>Rendimento</span>
          <strong>+{fmt(investimento.rendimento)}</strong>
        </Stat>
      </Stats>

      <Acoes $revelado={revelado}>
        <IconBtn type="button" onClick={() => onAportar?.(investimento)} title="Aportar" aria-label={`Aportar em ${investimento.nome}`}>
          <ArrowUpCircle size={15} aria-hidden="true" />
        </IconBtn>
        <IconBtn type="button" onClick={() => onEditar?.(investimento)} title="Editar" aria-label={`Editar ${investimento.nome}`}>
          <Edit2 size={15} aria-hidden="true" />
        </IconBtn>
        <IconBtn type="button" $danger onClick={() => onExcluir?.(investimento)} title="Excluir" aria-label={`Excluir ${investimento.nome}`}>
          <Trash2 size={15} aria-hidden="true" />
        </IconBtn>
      </Acoes>

      <Barra>
        <BarraTrilho>
          <BarraFill
            $cor={tipo.cor}
            // Enche com mola na entrada; `scaleX` para não forçar layout a cada quadro.
            initial={reduzido ? false : { scaleX: 0 }}
            animate={{ scaleX: fatia }}
            transition={reduzido ? { duration: 0 } : SPRING.soft}
          />
        </BarraTrilho>
        <BarraTexto>{fmtPct(fatia * 100)} da carteira</BarraTexto>
      </Barra>
    </Linha>
  );
}
