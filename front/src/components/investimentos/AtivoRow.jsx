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

/* Badge do indexador reconhecido ("CDI 110%"). Só existe quando o rendimento é derivado
   da curva — ativo de rendimento manual não ganha selo, senão o usuário leria como se o
   número estivesse sendo acompanhado quando não está. */
const Indexador = styled.span`
  display: inline-block; margin-left: 0.4rem; padding: 0.12rem 0.4rem;
  border-radius: 0.3rem; font-size: 0.66rem; font-weight: 700;
  letter-spacing: 0.02em;
  color: var(--dash-primary); background: var(--dash-primary-soft);
`;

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

/* Leitura secundária: o líquido de IR/IOF. O bruto continua sendo o número principal —
   é o que o extrato do banco mostra e o que mantém isento e tributado comparáveis. */
const StatNota = styled.small`
  display: block; margin-top: 0.1rem;
  font-size: 0.66rem; color: var(--dash-muted);
  font-variant-numeric: tabular-nums;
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

/* Pausado, e não removido: continua focável para o leitor de tela ler o motivo. */
const BotaoAportar = styled(IconBtn)`
  &[aria-disabled='true'] { opacity: 0.45; cursor: not-allowed; background: none; color: var(--dash-muted); }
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
 * O rendimento exibido é o **bruto** (decisão de produto: é o número do extrato do banco);
 * o líquido de IR/IOF entra como leitura secundária, e só quando o valor é derivado da
 * curva — para ativo de rendimento manual não existe líquido calculado.
 *
 * @param {object}   investimento - `{ id, nome, tipo, taxa, valor, rendimento,
 *                                     rendimentoLiquido, rendimentoCalculado, indexador }`
 * @param {number}   fatia        - participação no total da carteira, em 0..1
 * @param {Function} onAportar
 * @param {string}   [idMotivoAportePausado] - id do texto que explica a pausa de aportes em
 *   ativo (RP-12). Presente = botão desabilitado e descrito por esse texto.
 * @param {Function} onEditar
 * @param {Function} onExcluir
 */
export default function AtivoRow({ investimento, fatia = 0, onAportar, onEditar, onExcluir, idMotivoAportePausado }) {
  const reduzido = useReducedMotion();
  const [revelado, setRevelado] = useState(false);
  const tipo = tipoInfo(investimento.tipo);
  const pausado = Boolean(idMotivoAportePausado);

  const derivado = Boolean(investimento.rendimentoCalculado);
  const liquido = Number(investimento.rendimentoLiquido) || 0;
  // O líquido só vira leitura quando difere do bruto: em LCI/LCA/poupança (isentos) os
  // dois são iguais e repetir o mesmo número só faria ruído.
  const mostrarLiquido = derivado && liquido > 0 && liquido !== Number(investimento.rendimento);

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
          {derivado && investimento.indexador && (
            <Indexador data-indexador={investimento.indexador}>
              {investimento.indexador}
            </Indexador>
          )}
        </div>
      </Meta>

      <Stats>
        <Stat>
          <span>Aportado</span>
          <strong>{fmt(investimento.valor)}</strong>
        </Stat>
        <Stat $cor="var(--dash-primary)" data-rendimento={derivado ? 'derivado' : 'manual'}>
          <span>Rendimento</span>
          <strong>+{fmt(investimento.rendimento)}</strong>
          {mostrarLiquido && <StatNota>{fmt(liquido)} líquido</StatNota>}
        </Stat>
      </Stats>

      <Acoes $revelado={revelado}>
        <BotaoAportar
          type="button"
          aria-disabled={pausado || undefined}
          aria-describedby={idMotivoAportePausado}
          onClick={() => { if (!pausado) onAportar?.(investimento); }}
          title={pausado ? 'Aportes em ativos estão pausados' : 'Aportar'}
          aria-label={`Aportar em ${investimento.nome}`}
        >
          <ArrowUpCircle size={15} aria-hidden="true" />
        </BotaoAportar>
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
