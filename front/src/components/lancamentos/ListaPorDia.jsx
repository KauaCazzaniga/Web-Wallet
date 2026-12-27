// Componente: ListaPorDia
// Responsabilidade: lançamentos agrupados por dia, do mais recente para o mais antigo.
// Depende de: LinhaLancamento, EspacoContext, utils/lancamentos

import React, { useMemo } from 'react';
import styled from 'styled-components';
import LinhaLancamento from './LinhaLancamento';
import { useEspaco } from '../../contexts/EspacoContext';
import { diaHoje } from '../dashboard/dashboardUtils';
import { agruparPorDia, tituloDoDia } from '../../utils/lancamentos';

const Dia = styled.h3`
  margin: 0; padding: 22px 0 var(--e2); font: 700 var(--t-mini) / 1.4 var(--f-texto); color: var(--apagado);
`;
const Lista = styled.ul`margin: 0; padding: 0; list-style: none;`;

/** @param {{ lancamentos, contas, aoTrocarCategoria, acoesDe?: (l: object) => React.ReactNode }} props */
export default function ListaPorDia({ lancamentos, contas = [], aoTrocarCategoria, acoesDe }) {
  const { pessoaDe } = useEspaco();
  const grupos = useMemo(() => agruparPorDia(lancamentos), [lancamentos]);
  const contaPorId = useMemo(() => new Map(contas.map((c) => [String(c._id), c])), [contas]);
  const hoje = diaHoje();

  return grupos.map(({ dia, itens }) => (
    <section key={dia || 'sem-data'}>
      <Dia>{tituloDoDia(dia, hoje)}</Dia>
      <Lista>
        {itens.map((l) => (
          <LinhaLancamento
            key={l._id} lancamento={l} pessoa={pessoaDe(l.usuario_id)} conta={contaPorId.get(String(l.contaId))}
            aoTrocarCategoria={aoTrocarCategoria} acoes={acoesDe?.(l)}
          />
        ))}
      </Lista>
    </section>
  ));
}
