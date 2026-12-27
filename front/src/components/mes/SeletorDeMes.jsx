// Componente: SeletorDeMes
// Responsabilidade: trocar o mês com as setas ou pela lista. Mês à frente fica à parte, como parcela a
//   vencer.
// Depende de: hooks/useMesSelecionado (retorno), components/base

import React from 'react';
import styled from 'styled-components';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { BotaoIcone } from '../base/Botao';
import { formatarCompetencia } from '../dashboard/dashboardUtils';

const Grupo = styled.div`display: flex; align-items: center; margin-left: -12px;`;
const Caixa = styled.div`
  position: relative; display: flex; align-items: center;
  select {
    appearance: none; min-height: 44px; padding: 6px 34px 6px 10px; border: 0; border-radius: var(--raio-menor);
    background: none; color: var(--titulo); font: 500 var(--t-destaque) / 1.3 var(--f-titulo); cursor: pointer; max-width: 100%;
    transition: background-color 160ms, color 160ms;
    @media (hover: hover) { &:hover { background-color: var(--acao-suave); color: var(--acao); } }
  }
  option, optgroup { background: var(--superficie); color: var(--titulo); font: 400 16px var(--f-texto); }
  svg { position: absolute; right: 10px; pointer-events: none; color: var(--apagado); }
`;

/** @param {{ selecao: object }} props - retorno de `useMesSelecionado` */
export default function SeletorDeMes({ selecao: { mes, opcoes, definirMes } }) {
  const opcao = (m) => <option key={m} value={m}>{formatarCompetencia(m)}</option>;
  return (
    <Grupo>
      <BotaoIcone aria-label="Mês anterior" onClick={() => definirMes(opcoes.anterior)}><ChevronLeft size={22} aria-hidden="true" /></BotaoIcone>
      <Caixa>
        <select aria-label="Mês" value={mes} onChange={(e) => definirMes(e.target.value)}>
          {opcoes.futuros.length > 0 && <optgroup label="Parcelas a vencer">{[...opcoes.futuros].reverse().map(opcao)}</optgroup>}
          {opcoes.passados.map(opcao)}
        </select>
        <ChevronDown size={18} aria-hidden="true" />
      </Caixa>
      <BotaoIcone aria-label="Próximo mês" disabled={!opcoes.proximo} onClick={() => definirMes(opcoes.proximo)}><ChevronRight size={22} aria-hidden="true" /></BotaoIcone>
    </Grupo>
  );
}
