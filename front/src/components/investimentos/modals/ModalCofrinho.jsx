// Componente: ModalCofrinho
// Responsabilidade: cadastro e edição de um cofrinho (nome, ícone, cor, meta, prazo).
//   `valorAtual` NÃO aparece aqui: é projeção derivada das transações vinculadas (RG-1) —
//   o saldo só muda por depósito/saque.
// Depende de: ModalShell, investimentosStyles, investimentosUtils

import React from 'react';
import ModalShell from './ModalShell';
import {
  FormGroup, FormRow, FormActions, IconPicker, IconChoice, ColorPicker, ColorChoice,
} from '../investimentosStyles';
import { ICONES_COFRINHO, CORES_COFRINHO } from '../investimentosUtils';

/**
 * @param {boolean}  aberto
 * @param {boolean}  edicao
 * @param {object}   form - `{ nome, icone, cor, meta, prazo }`
 * @param {Function} onChangeCampo - (campo, valor) => void
 * @param {Function} onSalvar
 * @param {Function} onExcluir - só exibido em edição
 * @param {Function} onFechar
 * @param {boolean}  salvando
 */
export default function ModalCofrinho({
  aberto, edicao = false, form, onChangeCampo, onSalvar, onExcluir, onFechar, salvando = false,
}) {
  const campos = form || { nome: '', icone: '✈️', cor: '#3b82f6', meta: '', prazo: '' };
  const alterar = (campo) => (evento) => onChangeCampo?.(campo, evento.target.value);

  return (
    <ModalShell aberto={aberto} titulo={edicao ? 'Editar cofrinho' : 'Novo cofrinho'} onFechar={onFechar}>
      <FormGroup>
        <label htmlFor="cof-nome">Nome da meta</label>
        <input id="cof-nome" placeholder="Ex: Viagem Europa" value={campos.nome} onChange={alterar('nome')} />
      </FormGroup>

      <FormGroup>
        {/* Grupo de escolha: o rótulo acessível vem do `aria-label` do grupo, não de um
            `htmlFor` — não há um único controle para apontar. */}
        <label>Ícone</label>
        <IconPicker role="group" aria-label="Ícone do cofrinho">
          {ICONES_COFRINHO.map(icone => (
            <IconChoice
              key={icone}
              type="button"
              $selected={campos.icone === icone}
              aria-pressed={campos.icone === icone}
              aria-label={`Ícone ${icone}`}
              onClick={() => onChangeCampo?.('icone', icone)}
            >
              {icone}
            </IconChoice>
          ))}
        </IconPicker>
      </FormGroup>

      <FormGroup>
        <label>Cor</label>
        <ColorPicker role="group" aria-label="Cor do cofrinho">
          {CORES_COFRINHO.map(cor => (
            <ColorChoice
              key={cor}
              type="button"
              $color={cor}
              $selected={campos.cor === cor}
              aria-pressed={campos.cor === cor}
              aria-label={`Cor ${cor}`}
              onClick={() => onChangeCampo?.('cor', cor)}
            />
          ))}
        </ColorPicker>
      </FormGroup>

      <FormRow>
        <FormGroup>
          <label htmlFor="cof-meta">Meta (R$)</label>
          <input
            id="cof-meta"
            type="number" min="0" step="0.01" placeholder="0,00"
            value={campos.meta}
            onChange={alterar('meta')}
          />
        </FormGroup>
        <FormGroup>
          <label htmlFor="cof-prazo">Prazo (opcional)</label>
          <input id="cof-prazo" type="month" value={campos.prazo} onChange={alterar('prazo')} />
        </FormGroup>
      </FormRow>

      <FormActions>
        <button type="button" className="cancel" disabled={salvando} onClick={onFechar}>Cancelar</button>
        {edicao && (
          <button type="button" className="danger" disabled={salvando} onClick={onExcluir}>Excluir</button>
        )}
        <button type="button" className="save" disabled={salvando} onClick={onSalvar}>
          {salvando ? 'Salvando…' : edicao ? 'Salvar' : 'Criar'}
        </button>
      </FormActions>
    </ModalShell>
  );
}
