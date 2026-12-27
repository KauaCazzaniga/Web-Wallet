// Componente: SeletorDestinoInvestimento
// Responsabilidade: escolher o destino de um aporte (tipo de ativo, com nome e taxa) e
//   devolver { novoDestino }.
// Depende de: components/base, services/investments (TIPOS_INVESTIMENTO), constants/investimentos

import React, { useState } from 'react';
import styled from 'styled-components';
import Campo from './base/Campo';
import { Nota } from './base/Texto';
import { TIPOS_INVESTIMENTO } from '../services/investments';
import { APORTE_ATIVO_PAUSADO } from '../constants/investimentos';

const Grupo = styled.div`
  display: grid; grid-template-columns: 1fr 1fr; gap: var(--e3);
  > :first-child, > p { grid-column: 1 / -1; }
  @media (max-width: 460px) { > * { grid-column: 1 / -1; } }
`;

// ── Componente ────────────────────────────────────────────────────────────────────

/**
 * Seletor de destino de um aporte de investimento.
 *
 * @param {(destino: object|null) => void} onChange
 *   Chamado com `{ novoDestino: { destinoTipo: 'ativo', nome, tipo, taxa } }` quando há tipo e
 *   nome, ou com `null` enquanto o destino está incompleto.
 */
export default function SeletorDestinoInvestimento({ onChange }) {
  const [tipo, setTipo] = useState('');
  const [ativo, setAtivo] = useState({ nome: '', taxa: '' });

  const handleTipoChange = (e) => {
    // Trocar o tipo recomeça o formulário: o destino só vale depois do nome.
    setTipo(e.target.value);
    setAtivo({ nome: '', taxa: '' });
    onChange?.(null);
  };

  const atualizarAtivo = (campo, valor) => {
    const rascunho = { ...ativo, [campo]: valor };
    setAtivo(rascunho);
    const nome = rascunho.nome.trim();
    const taxa = Number(rascunho.taxa);
    onChange?.(nome
      ? { novoDestino: { destinoTipo: 'ativo', nome, tipo, taxa: Number.isFinite(taxa) ? taxa : 0 } }
      : null);
  };

  return (
    <Grupo>
      <Campo rotulo="Destino do investimento">
        <select value={tipo} onChange={handleTipoChange}>
          <option value="">Escolha o tipo de ativo</option>
          {TIPOS_INVESTIMENTO.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
      </Campo>
      {tipo && (
        <>
          <Campo rotulo="Nome do ativo">
            <input type="text" placeholder={tipo} value={ativo.nome} onChange={(e) => atualizarAtivo('nome', e.target.value)} />
          </Campo>
          <Campo rotulo="Taxa do ativo (%)">
            <input type="number" inputMode="decimal" min="0" step="0.01" value={ativo.taxa} onChange={(e) => atualizarAtivo('taxa', e.target.value)} />
          </Campo>
          {/* RP-12: o vínculo é gravado, mas o valor do ativo não muda enquanto congelado. */}
          {APORTE_ATIVO_PAUSADO && (
            <Nota>
              O aporte será registrado, mas o valor do ativo só vai ser atualizado quando as posições vierem do banco.
            </Nota>
          )}
        </>
      )}
    </Grupo>
  );
}
