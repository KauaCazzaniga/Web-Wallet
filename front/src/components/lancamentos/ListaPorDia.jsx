// Componente: ListaPorDia
// Responsabilidade: lançamentos agrupados por dia, do mais recente para o mais antigo.
// Depende de: LinhaLancamento, EspacoContext, utils/lancamentos

import React, { useMemo } from 'react';
import styled, { css, keyframes } from 'styled-components';
import { DUR_CSS, EASE_CSS } from '../../motion/tokens';
import LinhaLancamento from './LinhaLancamento';
import { useEspaco } from '../../contexts/EspacoContext';
import { diaHoje } from '../dashboard/dashboardUtils';
import { agruparPorDia, tituloDoDia } from '../../utils/lancamentos';

const acender = keyframes`from { transform: scale(0); }`;
const Dia = styled.h3`
  margin: 0; padding: 22px 0 var(--e2); font: 700 var(--t-mini) / 1.4 var(--f-texto); color: var(--apagado);
  ${(p) => p.$hoje && css`
    color: var(--titulo);
    &::before {
      content: ''; display: inline-block; width: 9px; height: 9px; margin-right: 8px; border-radius: 50%; background: var(--mistura-fina);
      box-shadow: 0 0 0 4px var(--trilho); animation: ${acender} ${DUR_CSS.slow} ${EASE_CSS.mola};
      @media (prefers-reduced-motion: reduce) { animation: none; }
    }
  `}
`;
const Lista = styled.ul`margin: 0; padding: 0; list-style: none;`;
/** A linha se arruma pela largura da lista, e não da tela: a mesma lista aparece larga em Lançamentos e estreita no Mês. */
const Dias = styled.div`container-type: inline-size;`;

/** @param {{ lancamentos, contas, aoTrocarCategoria, acoesDe?: (l: object) => React.ReactNode }} props */
export default function ListaPorDia({ lancamentos, contas = [], aoTrocarCategoria, acoesDe }) {
  const { pessoaDe } = useEspaco();
  const grupos = useMemo(() => agruparPorDia(lancamentos), [lancamentos]);
  const contaPorId = useMemo(() => new Map(contas.map((c) => [String(c._id), c])), [contas]);
  const hoje = diaHoje();

  return <Dias>{grupos.map(({ dia, itens }) => (
    <section key={dia || 'sem-data'}>
      <Dia $hoje={dia === hoje}>{tituloDoDia(dia, hoje)}</Dia>
      <Lista>
        {itens.map((l) => (
          <LinhaLancamento
            key={l._id} lancamento={l} pessoa={pessoaDe(l.usuario_id)} conta={contaPorId.get(String(l.contaId))}
            aoTrocarCategoria={aoTrocarCategoria} acoes={acoesDe?.(l)}
          />
        ))}
      </Lista>
    </section>
  ))}</Dias>;
}
