// Componente: MesAMes
// Responsabilidade: a comparação entre os meses, em tabela no computador e em lista no celular.
// Depende de: components/base, react-router-dom (cada mês abre a tela Mês)

import React from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { linhaViva } from '../../motion/efeitos';
import { rotularCompetencia } from '../../utils/aportes';
import { fmtCurrency } from '../dashboard/dashboardUtils';
import Mudanca from './Mudanca';

// Os papéis de tabela são declarados à mão: `display: grid` no celular os apagaria para o leitor de tela.
const Tabela = styled.table`
  width: 100%; border-collapse: collapse;
  th, td { padding: 6px 10px; text-align: right; vertical-align: middle; border-top: 1px solid var(--linha); }
  th:first-child, td:first-child { padding-left: 0; text-align: left; } td:last-child, th:last-child { padding-right: 0; }
  thead th { border: 0; font-size: var(--t-mini); font-weight: 600; color: var(--apagado); }
  tbody tr { height: 52px; }
  td { font-family: var(--f-titulo); color: var(--titulo); white-space: nowrap; }
  td.mudanca { font: 400 var(--t-mini) / 1.4 var(--f-texto); color: var(--apagado); white-space: normal; }
  td span { display: none; }
  @media (max-width: 760px) {
    &, tbody { display: block; } thead { position: absolute; clip-path: inset(50%); }
    tbody tr { ${linhaViva()} display: grid; grid-template-columns: 1fr auto; gap: 0 var(--e3); height: auto; padding: 6px 0; border-top: 1px solid var(--linha); }
    th, td { display: block; padding: 0; border: 0; } tbody th { align-self: center; }
    td { font-size: var(--t-mini); } td.gasto { font-size: var(--t-corpo); align-self: center; }
    td.mudanca { grid-column: 1 / -1; text-align: left; } td.mudanca:empty { display: none; }
    td.resultado { text-align: right; } td.receita { text-align: left; }
    td span { display: inline; font-family: var(--f-texto); color: var(--apagado); }
  }
`;
const Mes = styled(Link)`
  display: inline-flex; align-items: center; min-height: 44px; min-width: 48px; font: 500 var(--t-corpo) var(--f-titulo); color: var(--acao);
  text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 4px; white-space: nowrap;
  @media (hover: hover) { &:hover { text-decoration-thickness: 3px; text-decoration-color: var(--destaque); } }
`;

/** @param {{ linhas: object[] }} props - de `montarRelatorio`, em ordem */
export default function MesAMes({ linhas }) {
  return (
    <Tabela role="table" aria-labelledby="mes-a-mes">
      <thead role="rowgroup">
        <tr role="row">
          {['Mês', 'Gastos', 'Contra o mês anterior', 'Entrou', 'Sobrou'].map((t) => <th key={t} role="columnheader" scope="col">{t}</th>)}
        </tr>
      </thead>
      <tbody role="rowgroup">
        {[...linhas].reverse().map((l) => (
          <tr key={l.mes} role="row">
            <th role="rowheader" scope="row"><Mes to={`/mes?mes=${l.mes}`}>{rotularCompetencia(l.mes)}</Mes></th>
            {l.semDados ? <td role="cell" colSpan={4}>Não carregou</td> : (
              <>
                <td role="cell" className="gasto">{fmtCurrency(l.gasto)}</td>
                <td role="cell" className="mudanca">{l.emCurso ? 'Mês em curso' : <Mudanca mudanca={l.mudanca} comPercentual />}</td>
                <td role="cell" className="receita"><span>Entrou </span>{fmtCurrency(l.receita)}</td>
                <td role="cell" className="resultado"><span>{l.resultado < 0 ? 'Faltou ' : 'Sobrou '}</span>{fmtCurrency(l.resultado)}</td>
              </>
            )}
          </tr>
        ))}
      </tbody>
    </Tabela>
  );
}
