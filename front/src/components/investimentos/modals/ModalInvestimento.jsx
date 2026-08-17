// Componente: ModalInvestimento
// Responsabilidade: cadastro e edição de um ativo da carteira.
//   RI-3: `valor` é projeção derivada dos aportes — na edição o campo é somente leitura e
//   o payload leva só metadados. Para mudar o saldo existe a ação "Aportar".
// Depende de: ModalShell, investimentosStyles, investimentosUtils

import React from 'react';
import ModalShell from './ModalShell';
import { FormGroup, FormRow, FormActions } from '../investimentosStyles';
import { TIPOS_ATIVO } from '../investimentosUtils';

/**
 * @param {boolean}  aberto
 * @param {boolean}  edicao - true quando está editando um ativo existente
 * @param {object}   form   - `{ tipo, nome, taxa, valor, mesInicio }`
 * @param {Function} onChangeCampo - (campo, valor) => void
 * @param {Function} onSalvar
 * @param {Function} onFechar
 * @param {boolean}  salvando
 */
export default function ModalInvestimento({
  aberto, edicao = false, form, onChangeCampo, onSalvar, onFechar, salvando = false,
}) {
  const campos = form || { tipo: 'CDB', nome: '', taxa: '', valor: '', mesInicio: '' };
  const alterar = (campo) => (evento) => onChangeCampo?.(campo, evento.target.value);

  return (
    <ModalShell aberto={aberto} titulo={edicao ? 'Editar investimento' : 'Novo investimento'} onFechar={onFechar}>
      <FormGroup>
        <label htmlFor="inv-tipo">Tipo de ativo</label>
        <select id="inv-tipo" value={campos.tipo} onChange={alterar('tipo')}>
          {TIPOS_ATIVO.map(tipo => (
            <option key={tipo.key} value={tipo.key}>{tipo.icone} {tipo.label}</option>
          ))}
        </select>
      </FormGroup>

      <FormGroup>
        <label htmlFor="inv-nome">Nome / Descrição</label>
        <input
          id="inv-nome"
          placeholder="Ex: CDB Banco Inter 110% CDI"
          value={campos.nome}
          onChange={alterar('nome')}
        />
      </FormGroup>

      <FormRow>
        <FormGroup>
          <label htmlFor="inv-taxa">Taxa / Indexador</label>
          <input id="inv-taxa" placeholder="Ex: 110% CDI" value={campos.taxa} onChange={alterar('taxa')} />
        </FormGroup>
        <FormGroup>
          <label htmlFor="inv-mes">Mês de início</label>
          <input id="inv-mes" type="month" value={campos.mesInicio} onChange={alterar('mesInicio')} />
        </FormGroup>
      </FormRow>

      <FormGroup>
        <label htmlFor="inv-valor">
          {edicao ? 'Valor aportado (R$) — derivado dos aportes' : 'Valor já aportado (R$)'}
        </label>
        <input
          id="inv-valor"
          type="number" min="0" step="0.01" placeholder="0,00"
          value={campos.valor}
          readOnly={edicao}
          disabled={edicao}
          onChange={alterar('valor')}
        />
        {edicao && (
          <small>O saldo vem das transações de aporte. Use “Aportar” para movimentá-lo.</small>
        )}
      </FormGroup>

      <FormActions>
        <button type="button" className="cancel" disabled={salvando} onClick={onFechar}>Cancelar</button>
        <button type="button" className="save" disabled={salvando} onClick={onSalvar}>
          {salvando ? 'Salvando…' : edicao ? 'Salvar' : 'Registrar'}
        </button>
      </FormActions>
    </ModalShell>
  );
}
