// Componente: ModalMovimentarCofrinho
// Responsabilidade: depósito e saque de um cofrinho (RG-1/RG-2). Valor positivo deposita,
//   negativo saca; nos dois casos o backend cria a transação vinculada e reprojeta o saldo.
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
 * O alvo (`cofrinho`) precisa continuar preenchido durante a saída animada — a página
 * mantém o objeto e alterna apenas `aberto`.
 *
 * @param {boolean}  aberto
 * @param {object}   cofrinho - `{ id, nome, cor }` do cofrinho alvo
 * @param {string}   valor
 * @param {Function} onChangeValor
 * @param {Function} onConfirmar
 * @param {Function} onFechar
 * @param {boolean}  salvando
 */
export default function ModalMovimentarCofrinho({
  aberto, cofrinho, valor = '', onChangeValor, onConfirmar, onFechar, salvando = false,
}) {
  const alvo = cofrinho;

  return (
    <ModalShell aberto={aberto} titulo="Movimentar cofrinho" onFechar={onFechar} sm>
      <Explicacao>
        <strong>{alvo?.nome}</strong> — informe um valor positivo para depositar ou negativo para sacar.
      </Explicacao>

      <FormGroup>
        <label htmlFor="cofrinho-valor">Valor (R$)</label>
        <input
          id="cofrinho-valor"
          type="number" step="0.01" placeholder="Ex: 500 ou -200"
          value={valor}
          autoFocus
          onChange={e => onChangeValor?.(e.target.value)}
        />
      </FormGroup>

      <FormActions>
        <button type="button" className="cancel" disabled={salvando} onClick={onFechar}>Cancelar</button>
        <button
          type="button"
          className="save"
          disabled={salvando}
          style={alvo?.cor ? { background: `linear-gradient(135deg, ${alvo.cor}cc, ${alvo.cor})` } : undefined}
          onClick={onConfirmar}
        >
          {salvando ? 'Aguarde…' : 'Confirmar'}
        </button>
      </FormActions>
    </ModalShell>
  );
}
