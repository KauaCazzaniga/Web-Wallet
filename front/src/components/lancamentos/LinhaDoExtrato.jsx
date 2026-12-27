// Componente: LinhaDoExtrato
// Responsabilidade: uma linha lida do PDF: incluir ou não, tipo, categoria e destino do aporte.
// Depende de: OpcoesDeCategoria, SeletorDestinoInvestimento, utils/lancamentos

import React from 'react';
import styled from 'styled-components';
import OpcoesDeCategoria from './OpcoesDeCategoria';
import SeletorDestinoInvestimento from '../SeletorDestinoInvestimento';
import { CATEGORIAS_IMPORTACAO } from '../../utils/categorizador';
import { CATEGORIA_INVESTIMENTO } from '../../utils/aportes';
import { diaPorExtenso } from '../../utils/lancamentos';
import { useFinance } from '../../context/FinanceContext';
import { diaHoje, fmtCurrency } from '../dashboard/dashboardUtils';

const Linha = styled.li`
  display: grid; grid-template-columns: minmax(0, 1fr) 116px 220px; gap: var(--e2) var(--e3); align-items: center;
  padding: var(--e3) 0; border-top: 1px solid var(--linha);
  > div:last-child:not(:first-child) { grid-column: 1 / -1; }
  select {
    width: 100%; min-width: 0; min-height: 44px; padding: 8px 10px; border: 1px solid var(--contorno);
    border-radius: var(--raio-menor); background: var(--superficie); color: var(--titulo); font: 400 var(--t-corpo) var(--f-texto);
  }
  @media (max-width: 760px) { grid-template-columns: 116px minmax(0, 1fr); > label { grid-column: 1 / -1; } }
`;
const Incluir = styled.label`
  display: flex; align-items: center; gap: var(--e3); min-height: 44px; min-width: 0; cursor: pointer;
  input { flex: none; width: 22px; height: 22px; accent-color: var(--acao); }
  > span { flex: 1; min-width: 0; }
  strong { display: block; font: 500 var(--t-corpo) / 1.35 var(--f-titulo); color: var(--titulo); overflow-wrap: anywhere; }
  small { display: block; font-size: var(--t-mini); color: var(--apagado); }
  em { font-style: normal; font-weight: 700; color: var(--negativo); }
`;

/**
 * @param {object} transacao
 * @param {(mudanca: { incluir?, tipo?, categoria? }) => void} aoMudar
 * @param {(destino: object|null) => void} aoEscolherDestino
 */
export default function LinhaDoExtrato({ transacao, aoMudar, aoEscolherDestino }) {
  const { hiddenCatLabels = [] } = useFinance();
  const { descricao, tipo, categoria, data, valor, incluir, duplicada, aprendida } = transacao;
  const categorias = CATEGORIAS_IMPORTACAO.filter((c) => !hiddenCatLabels.includes(c));
  const dia = /^\d{4}-\d{2}-\d{2}$/.test(data || '') ? diaPorExtenso(data, diaHoje()) : 'sem data';

  return (
    <Linha>
      <Incluir>
        <input type="checkbox" checked={Boolean(incluir)} onChange={(e) => aoMudar({ incluir: e.target.checked })} />
        <span>
          <strong>{descricao}</strong>
          <small>
            {tipo === 'receita' ? '+' : '−'} {fmtCurrency(valor)}, {dia}
            {duplicada && <em>. Parece repetido</em>}
            {aprendida && '. Categoria aprendida'}
          </small>
        </span>
      </Incluir>
      <select aria-label={`Tipo de ${descricao}`} value={tipo} onChange={(e) => aoMudar({ tipo: e.target.value })}>
        <option value="despesa">Saiu</option>
        <option value="receita">Entrou</option>
      </select>
      <select aria-label={`Categoria de ${descricao}`} value={categoria} onChange={(e) => aoMudar({ categoria: e.target.value, aprendida: false })}>
        <OpcoesDeCategoria atual={categoria} lista={categorias} />
      </select>
      {categoria === CATEGORIA_INVESTIMENTO && <div><SeletorDestinoInvestimento onChange={aoEscolherDestino} /></div>}
    </Linha>
  );
}
