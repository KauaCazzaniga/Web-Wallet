// Componente: CofrinhosPanel
// Responsabilidade: painel "Cofrinhos" — grade de metas de poupança com entrada escalonada.
// Depende de: CofrinhoCard, investimentosStyles, motion/Reveal

import React from 'react';
import styled from 'styled-components';
import { Plus, PiggyBank } from 'lucide-react';
import Reveal from '../../motion/Reveal';
import CofrinhoCard from './CofrinhoCard';
import {
  Panel, PanelHeader, PanelTitle, AddButton, EmptyState,
} from './investimentosStyles';

/** Cor da marca dos cofrinhos — distingue o bloco da carteira sem sair da paleta. */
const COR_COFRINHO = '#ec4899';

const Grade = styled.div`
  display: grid; gap: 1rem;
  grid-template-columns: repeat(2, 1fr);
  @media (max-width: 520px) { grid-template-columns: 1fr; }
  @media (min-width: 900px) { grid-template-columns: repeat(4, 1fr); }
`;

/**
 * Painel de cofrinhos.
 *
 * @param {Array}    cofrinhos
 * @param {Function} onNovo
 * @param {Function} onEditar
 * @param {Function} onMovimentar
 */
export default function CofrinhosPanel({ cofrinhos = [], onNovo, onEditar, onMovimentar }) {
  return (
    <Reveal>
      <Panel>
        <PanelHeader>
          <PanelTitle>
            <h2>Cofrinhos</h2>
            <p>Metas para viagens, compras e objetivos pessoais</p>
          </PanelTitle>
          <AddButton type="button" $color={COR_COFRINHO} onClick={onNovo}>
            <Plus size={14} aria-hidden="true" /> Cofrinho
          </AddButton>
        </PanelHeader>

        {cofrinhos.length === 0 ? (
          <EmptyState>
            <PiggyBank size={36} strokeWidth={1.2} aria-hidden="true" />
            <p>Nenhum cofrinho criado ainda.</p>
          </EmptyState>
        ) : (
          <Grade>
            {cofrinhos.map((cofrinho, indice) => (
              <Reveal key={cofrinho.id} index={indice} amount={0.3}>
                <CofrinhoCard
                  cofrinho={cofrinho}
                  onEditar={onEditar}
                  onMovimentar={onMovimentar}
                />
              </Reveal>
            ))}
          </Grade>
        )}
      </Panel>
    </Reveal>
  );
}
