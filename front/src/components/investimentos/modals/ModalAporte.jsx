// Componente: ModalAporte
// Responsabilidade: registrar um aporte num ativo (RI-1) — o aporte entra como
//   transferência no extrato do mês corrente e o saldo do ativo é reprojetado a partir do ledger.
// Depende de: ModalShell, investimentosStyles

import React from 'react';
import styled from 'styled-components';
import ModalShell from './ModalShell';
import { FormGroup, FormActions } from '../investimentosStyles';

const Explicacao = styled.p`
  font-size: 0.85rem; color: var(--dash-muted); margin-bottom: 1rem; line-height: 1.5;
  strong { color: var(--dash-heading); }
`;

/**
 * O alvo (`ativo`) precisa continuar preenchido enquanto o modal executa a saída animada —
 * por isso a página mantém o objeto e alterna apenas `aberto`. Zerar o alvo no fechamento
 * faria o nome do ativo sumir no meio do fade.
 *
 * @param {boolean}  aberto
 * @param {object}   ativo - `{ id, nome }` do ativo alvo
 * @param {string}   valor
 * @param {Function} onChangeValor
 * @param {Function} onConfirmar
 * @param {Function} onFechar
 * @param {boolean}  salvando
 */
export default function ModalAporte({
  aberto, ativo, valor = '', onChangeValor, onConfirmar, onFechar, salvando = false,
}) {
  const alvo = ativo;

  return (
    <ModalShell aberto={aberto} titulo="Registrar aporte" onFechar={onFechar} sm>
      <Explicacao>
        <strong>{alvo?.nome}</strong> — o aporte entra no extrato deste mês como transferência e não conta como despesa.
      </Explicacao>

      <FormGroup>
        <label htmlFor="aporte-valor">Valor (R$)</label>
        <input
          id="aporte-valor"
          type="number" min="0" step="0.01" placeholder="Ex: 500"
          value={valor}
          autoFocus
          onChange={e => onChangeValor?.(e.target.value)}
        />
      </FormGroup>

      <FormActions>
        <button type="button" className="cancel" disabled={salvando} onClick={onFechar}>Cancelar</button>
        <button type="button" className="save" disabled={salvando} onClick={onConfirmar}>
          {salvando ? 'Aguarde…' : 'Confirmar'}
        </button>
      </FormActions>
    </ModalShell>
  );
}
