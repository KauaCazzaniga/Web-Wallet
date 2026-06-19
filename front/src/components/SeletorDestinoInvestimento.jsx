// Componente: SeletorDestinoInvestimento
// Responsabilidade: escolher o destino de um aporte (cofrinho existente, tipo de ativo,
//   criar cofrinho novo, ou personalizar ativo novo) e devolver { investimentoRef | novoDestino }.
// Depende de: services/investments (listarCofrinhos, TIPOS_INVESTIMENTO)

import React, { useEffect, useState } from 'react';
import styled from 'styled-components';
import { listarCofrinhos, TIPOS_INVESTIMENTO } from '../services/investments';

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
const Row = styled.div`
  display: flex; gap: 0.75rem;
  > * { flex: 1; }
`;
const ColorRow = styled.div`
  display: flex; gap: 0.4rem; flex-wrap: wrap;
`;
const ColorDot = styled.button`
  width: 1.65rem; height: 1.65rem; border-radius: 50%; cursor: pointer;
  background: ${p => p.$cor};
  border: 2px solid ${p => (p.$active ? 'var(--dash-heading)' : 'transparent')};
  box-shadow: inset 0 0 0 1px rgba(0,0,0,0.08);
  transition: transform 0.15s ease;
  &:hover { transform: scale(1.12); }
`;

// ── Constantes locais ────────────────────────────────────────────────────────────
const CORES_COFRINHO = ['#7F77DD', '#5b67ff', '#16a34a', '#eab308', '#dc2626', '#0ea5e9', '#ec4899'];
const ICONES_COFRINHO = ['🐷', '✈️', '🏠', '🚗', '🎓', '💍', '🎁'];

// Valores especiais do select que não correspondem a um cofrinho existente
const OPT_VAZIO = '';
const OPT_NOVO_COFRINHO = '__novo_cofrinho__';
const PREFIXO_TIPO = 'tipo:';

// ── Componente ────────────────────────────────────────────────────────────────────

/**
 * Seletor de destino de um aporte de investimento.
 *
 * API de props:
 * @param {object|null} value
 *   Destino atual. Pode ser:
 *   - `{ investimentoRef: { destinoTipo, destinoId } }` — cofrinho/ativo existente;
 *   - `{ novoDestino: {...} }` — criação na hora;
 *   - `null` — nenhum destino selecionado.
 * @param {(destino: object|null) => void} onChange
 *   Chamado sempre que um destino válido é resolvido, ou com `null` ao limpar.
 *   Formatos emitidos:
 *   - cofrinho existente: `{ investimentoRef: { destinoTipo: 'cofrinho', destinoId } }`
 *   - novo cofrinho:      `{ novoDestino: { destinoTipo: 'cofrinho', nome, valorMeta, cor, icone } }`
 *   - novo ativo (tipo):  `{ novoDestino: { destinoTipo: 'ativo', nome, tipo, taxa } }`
 *
 * Acessibilidade: o select tem label "Destino do investimento"; os mini-forms
 * expõem campos com label/aria-label para `getByLabelText`.
 */
export default function SeletorDestinoInvestimento({ value, onChange }) {
  const [cofrinhos, setCofrinhos] = useState([]);
  const [carregando, setCarregando] = useState(true);

  // Valor selecionado no <select> (controla qual mini-form aparece)
  const [selecionado, setSelecionado] = useState(OPT_VAZIO);

  // Rascunho do mini-form de novo cofrinho
  const [novoCofrinho, setNovoCofrinho] = useState({
    nome: '', valorMeta: '', cor: CORES_COFRINHO[0], icone: ICONES_COFRINHO[0],
  });
  // Rascunho do mini-form de novo ativo (quando um tipo é escolhido)
  const [novoAtivo, setNovoAtivo] = useState({ nome: '', taxa: '' });

  useEffect(() => {
    let vivo = true;
    listarCofrinhos()
      .then(({ cofrinhos: lista }) => { if (vivo) setCofrinhos(lista || []); })
      .catch(() => { if (vivo) setCofrinhos([]); })
      .finally(() => { if (vivo) setCarregando(false); });
    return () => { vivo = false; };
  }, []);

  const limpar = () => {
    onChange?.(null);
  };

  const handleSelectChange = (e) => {
    const v = e.target.value;
    setSelecionado(v);

    if (v === OPT_VAZIO) { limpar(); return; }

    if (v === OPT_NOVO_COFRINHO) {
      // Aguarda o usuário preencher o mini-form antes de emitir.
      limpar();
      return;
    }

    if (v.startsWith(PREFIXO_TIPO)) {
      // Aguarda o mini-form de ativo (nome/taxa).
      setNovoAtivo({ nome: '', taxa: '' });
      limpar();
      return;
    }

    // Caso contrário, é o id de um cofrinho existente.
    onChange?.({ investimentoRef: { destinoTipo: 'cofrinho', destinoId: v } });
  };

  // Emite o novoDestino do cofrinho quando os campos mínimos estão válidos.
  const emitirNovoCofrinho = (draft) => {
    const valorMeta = Number(draft.valorMeta);
    if (draft.nome.trim() && Number.isFinite(valorMeta) && valorMeta >= 1) {
      onChange?.({
        novoDestino: {
          destinoTipo: 'cofrinho',
          nome: draft.nome.trim(),
          valorMeta,
          cor: draft.cor,
          icone: draft.icone,
        },
      });
    } else {
      limpar();
    }
  };

  // Emite o novoDestino do ativo quando o nome está preenchido.
  const emitirNovoAtivo = (draft, tipo) => {
    if (draft.nome.trim()) {
      const taxa = Number(draft.taxa);
      onChange?.({
        novoDestino: {
          destinoTipo: 'ativo',
          nome: draft.nome.trim(),
          tipo,
          taxa: Number.isFinite(taxa) ? taxa : 0,
        },
      });
    } else {
      limpar();
    }
  };

  const tipoEscolhido = selecionado.startsWith(PREFIXO_TIPO)
    ? selecionado.slice(PREFIXO_TIPO.length)
    : null;

  return (
    <Wrap>
      <Field>
        <label htmlFor="destino-investimento">Destino do investimento</label>
        <select
          id="destino-investimento"
          aria-label="Destino do investimento"
          value={selecionado}
          onChange={handleSelectChange}
          disabled={carregando}
        >
          <option value={OPT_VAZIO}>Selecione um destino…</option>

          {cofrinhos.length > 0 && (
            <optgroup label="Cofrinhos">
              {cofrinhos.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.icone ? `${c.icone} ` : ''}{c.nome}
                </option>
              ))}
            </optgroup>
          )}

          <optgroup label="Tipos de ativo">
            {TIPOS_INVESTIMENTO.map((t) => (
              <option key={t} value={`${PREFIXO_TIPO}${t}`}>{t}</option>
            ))}
          </optgroup>

          <optgroup label="Criar novo">
            <option value={OPT_NOVO_COFRINHO}>➕ Novo cofrinho</option>
          </optgroup>
        </select>
      </Field>

      {/* Mini-form: novo cofrinho */}
      {selecionado === OPT_NOVO_COFRINHO && (
        <InlineForm>
          <Field>
            <label htmlFor="novo-cofrinho-nome">Nome do cofrinho</label>
            <input
              id="novo-cofrinho-nome"
              aria-label="Nome do cofrinho"
              type="text"
              value={novoCofrinho.nome}
              onChange={(e) => {
                const draft = { ...novoCofrinho, nome: e.target.value };
                setNovoCofrinho(draft);
                emitirNovoCofrinho(draft);
              }}
            />
          </Field>
          <Field>
            <label htmlFor="novo-cofrinho-meta">Meta (R$)</label>
            <input
              id="novo-cofrinho-meta"
              aria-label="Meta do cofrinho"
              type="number"
              min="1"
              step="0.01"
              value={novoCofrinho.valorMeta}
              onChange={(e) => {
                const draft = { ...novoCofrinho, valorMeta: e.target.value };
                setNovoCofrinho(draft);
                emitirNovoCofrinho(draft);
              }}
            />
          </Field>
          <Field>
            <label>Cor</label>
            <ColorRow role="group" aria-label="Cor do cofrinho">
              {CORES_COFRINHO.map((cor) => (
                <ColorDot
                  key={cor}
                  type="button"
                  $cor={cor}
                  $active={novoCofrinho.cor === cor}
                  aria-label={`Cor ${cor}`}
                  aria-pressed={novoCofrinho.cor === cor}
                  onClick={() => {
                    const draft = { ...novoCofrinho, cor };
                    setNovoCofrinho(draft);
                    emitirNovoCofrinho(draft);
                  }}
                />
              ))}
            </ColorRow>
          </Field>
          <Field>
            <label htmlFor="novo-cofrinho-icone">Ícone</label>
            <select
              id="novo-cofrinho-icone"
              aria-label="Ícone do cofrinho"
              value={novoCofrinho.icone}
              onChange={(e) => {
                const draft = { ...novoCofrinho, icone: e.target.value };
                setNovoCofrinho(draft);
                emitirNovoCofrinho(draft);
              }}
            >
              {ICONES_COFRINHO.map((ic) => (
                <option key={ic} value={ic}>{ic}</option>
              ))}
            </select>
          </Field>
        </InlineForm>
      )}

      {/* Mini-form: novo ativo a partir de um tipo escolhido */}
      {tipoEscolhido && (
        <InlineForm>
          <Row>
            <Field>
              <label htmlFor="novo-ativo-nome">Nome do ativo</label>
              <input
                id="novo-ativo-nome"
                aria-label="Nome do ativo"
                type="text"
                placeholder={tipoEscolhido}
                value={novoAtivo.nome}
                onChange={(e) => {
                  const draft = { ...novoAtivo, nome: e.target.value };
                  setNovoAtivo(draft);
                  emitirNovoAtivo(draft, tipoEscolhido);
                }}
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
                value={novoAtivo.taxa}
                onChange={(e) => {
                  const draft = { ...novoAtivo, taxa: e.target.value };
                  setNovoAtivo(draft);
                  emitirNovoAtivo(draft, tipoEscolhido);
                }}
              />
            </Field>
          </Row>
        </InlineForm>
      )}
    </Wrap>
  );
}
