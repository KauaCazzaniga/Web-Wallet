// Componente: ModalConfirmacao
// Responsabilidade: confirmação de ação destrutiva (exclusão de ativo ou de cofrinho).
//   Existe porque `window.confirm` é proibido no projeto — confirmação é React + toast.
// Depende de: ModalShell, investimentosStyles

import React from 'react';
import styled from 'styled-components';
import ModalShell from './ModalShell';
import { FormActions } from '../investimentosStyles';

const Texto = styled.p`
  font-size: 0.875rem; color: var(--dash-text); line-height: 1.6;
  strong { color: var(--dash-heading); }
`;

/**
 * @param {boolean}  aberto
 * @param {string}   titulo
 * @param {string}   [descricao] - complemento opcional acima do aviso padrão
 * @param {string}   [rotuloConfirmar]
 * @param {Function} onConfirmar
 * @param {Function} onFechar
 * @param {boolean}  processando
 */
export default function ModalConfirmacao({
  aberto,
  titulo,
  descricao,
  rotuloConfirmar = 'Excluir',
  onConfirmar,
  onFechar,
  processando = false,
}) {
  return (
    <ModalShell aberto={aberto} titulo={titulo} onFechar={onFechar} sm>
      <Texto>
        {descricao ? `${descricao} ` : 'Tem certeza? '}
        <strong>Esta ação não pode ser desfeita.</strong>
      </Texto>

      <FormActions>
        <button type="button" className="cancel" disabled={processando} onClick={onFechar}>Cancelar</button>
        <button type="button" className="danger" disabled={processando} onClick={onConfirmar}>
          {processando ? 'Removendo…' : rotuloConfirmar}
        </button>
      </FormActions>
    </ModalShell>
  );
}
