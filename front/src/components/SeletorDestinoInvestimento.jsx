// Componente: SeletorDestinoInvestimento
// Responsabilidade: escolher o destino de um aporte (tipo de ativo, com nome e taxa) e
//   devolver { novoDestino }.
// Depende de: services/investments (TIPOS_INVESTIMENTO), constants/investimentos

import React, { useState } from 'react';
import styled from 'styled-components';
import { TIPOS_INVESTIMENTO } from '../services/investments';
import { APORTE_ATIVO_PAUSADO } from '../constants/investimentos';

// ── Styled ──────────────────────────────────────────────────────────────────────
const Wrap = styled.div`
  display: flex; flex-direction: column; gap: 0.75rem;
`;
const Field = styled.div`
  display: flex; flex-direction: column; gap: 0.4rem;
  label {
    font-size: 0.75rem; font-weight: 600; color: var(--dash-muted-strong);
    text-transform: uppercase; letter-spacing: 0.03em;
  }
  input, select {
    padding: 0.7rem 0.875rem; border: 1px solid var(--dash-border);
    border-radius: 0.5rem; font-size: 0.875rem; outline: none;
    background: var(--dash-input-bg); color: var(--dash-heading);
    -webkit-text-fill-color: var(--dash-heading); transition: all 0.15s;
    &:focus { border-color: var(--dash-primary); box-shadow: 0 0 0 3px rgba(96,165,250,0.15); }
  }
  select { appearance: none; }
  option { color: var(--dash-heading); background: var(--dash-surface); }
`;
const InlineForm = styled.div`
  display: flex; flex-direction: column; gap: 0.75rem;
  padding: 0.9rem 1rem; border: 1px solid var(--dash-border);
  border-radius: 0.75rem; background: var(--dash-surface-muted);
`;
const Nota = styled.p`
  margin: 0; font-size: 0.8rem; line-height: 1.5; color: var(--dash-muted);
`;
const Row = styled.div`
  display: flex; gap: 0.75rem;
  > * { flex: 1; }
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
    <Wrap>
      <Field>
        <label htmlFor="destino-investimento">Destino do investimento</label>
        <select
          id="destino-investimento"
          aria-label="Destino do investimento"
          value={tipo}
          onChange={handleTipoChange}
        >
          <option value="">Selecione o tipo de ativo…</option>
          {TIPOS_INVESTIMENTO.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
      </Field>

      {tipo && (
        <InlineForm>
          <Row>
            <Field>
              <label htmlFor="novo-ativo-nome">Nome do ativo</label>
              <input
                id="novo-ativo-nome"
                aria-label="Nome do ativo"
                type="text"
                placeholder={tipo}
                value={ativo.nome}
                onChange={(e) => atualizarAtivo('nome', e.target.value)}
              />
            </Field>
            <Field>
              <label htmlFor="novo-ativo-taxa">Taxa (%)</label>
              <input
                id="novo-ativo-taxa"
                aria-label="Taxa do ativo"
                type="number"
                min="0"
                step="0.01"
                value={ativo.taxa}
                onChange={(e) => atualizarAtivo('taxa', e.target.value)}
              />
            </Field>
          </Row>
          {/* RP-12: o vínculo é gravado, mas o valor do ativo não muda enquanto congelado. */}
          {APORTE_ATIVO_PAUSADO && (
            <Nota>
              A transação será registrada, mas o valor do ativo só vai ser atualizado quando as
              posições vierem do banco.
            </Nota>
          )}
        </InlineForm>
      )}
    </Wrap>
  );
}
