// Componente: CarteiraPanel
// Responsabilidade: painel "Minha Carteira" — lista de ativos com participação de cada um
//   no total, entrada escalonada e o total aportado + rendimento no rodapé.
// Depende de: AtivoRow, investimentosStyles, motion/Reveal, investimentosUtils

import React from 'react';
import styled from 'styled-components';
import { Plus, Coins } from 'lucide-react';
import Reveal from '../../motion/Reveal';
import AtivoRow from './AtivoRow';
import {
  Panel, PanelHeader, PanelTitle, AddButton, EmptyState,
} from './investimentosStyles';
import { fmt, participacao } from './investimentosUtils';

const Lista = styled.div`
  display: flex; flex-direction: column; gap: 0.65rem;
`;

const AvisoPausa = styled.p`
  margin-bottom: 0.9rem; font-size: 0.82rem; line-height: 1.5; color: var(--dash-muted);
`;

const Total = styled.div`
  margin-top: 1rem; padding: 0.85rem 1.1rem;
  background: var(--dash-table-head); border: 1px solid var(--dash-border);
  border-radius: 0.65rem;
  display: flex; align-items: center; justify-content: space-between; gap: 0.75rem;
  font-size: 0.85rem; font-weight: 600; color: var(--dash-muted-strong);
  strong { font-size: 1rem; color: var(--dash-heading); font-variant-numeric: tabular-nums; }
`;

const ID_AVISO_PAUSA = 'carteira-aporte-pausado';

/**
 * Painel da carteira de ativos.
 *
 * @param {Array}    investimentos - ativos ativos do usuário
 * @param {number}   total         - patrimônio em ativos (aporte + rendimento)
 * @param {string}   [motivoAportePausado] - explicação da pausa; presente = Aportar desabilitado
 * @param {Function} onNovo
 * @param {Function} onAportar
 * @param {Function} onEditar
 * @param {Function} onExcluir
 */
export default function CarteiraPanel({
  investimentos = [],
  total = 0,
  motivoAportePausado,
  onNovo,
  onAportar,
  onEditar,
  onExcluir,
}) {
  // A participação usa o mesmo total exibido no rodapé (aporte + rendimento), senão as
  // fatias somariam mais de 100% para quem tem rendimento acumulado.
  const base = investimentos.reduce((soma, inv) => soma + (inv.valor || 0) + (inv.rendimento || 0), 0);

  return (
    <Reveal>
      <Panel>
        <PanelHeader>
          <PanelTitle>
            <h2>Minha Carteira</h2>
            <p>Seus investimentos por tipo de ativo</p>
          </PanelTitle>
          <AddButton type="button" onClick={onNovo}>
            <Plus size={14} aria-hidden="true" /> Investimento
          </AddButton>
        </PanelHeader>

        {investimentos.length === 0 ? (
          <EmptyState>
            <Coins size={36} strokeWidth={1.2} aria-hidden="true" />
            <p>Nenhum investimento registrado ainda.</p>
          </EmptyState>
        ) : (
          <>
            {motivoAportePausado && <AvisoPausa id={ID_AVISO_PAUSA}>{motivoAportePausado}</AvisoPausa>}
            <Lista>
              {investimentos.map((investimento, indice) => (
                <Reveal key={investimento.id} index={indice} amount={0.3}>
                  <AtivoRow
                    investimento={investimento}
                    fatia={participacao((investimento.valor || 0) + (investimento.rendimento || 0), base)}
                    onAportar={onAportar}
                    idMotivoAportePausado={motivoAportePausado ? ID_AVISO_PAUSA : undefined}
                    onEditar={onEditar}
                    onExcluir={onExcluir}
                  />
                </Reveal>
              ))}
            </Lista>
            <Total>
              <span>Total investido (aporte + rendimento)</span>
              <strong>{fmt(total)}</strong>
            </Total>
          </>
        )}
      </Panel>
    </Reveal>
  );
}
