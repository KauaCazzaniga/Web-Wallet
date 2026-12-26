// Componente: ModalInvestimento
// Responsabilidade: cadastro e edição de um ativo da carteira.
//   RI-3: `valor` é projeção derivada dos aportes — na edição o campo é somente leitura e
//   o payload leva só metadados. Para mudar o saldo existe a ação "Aportar".
//   RR-1: `rendimento` é derivado da taxa contratada sempre que o indexador é reconhecido —
//   nesse caso o campo também é somente leitura, e o backend rejeita o envio com 400.
// Depende de: ModalShell, investimentosStyles, investimentosUtils

import React from 'react';
import ModalShell from './ModalShell';
import { FormGroup, FormRow, FormActions } from '../investimentosStyles';
import { TIPOS_ATIVO, fmt } from '../investimentosUtils';

/**
 * @param {boolean}  aberto
 * @param {boolean}  edicao - true quando está editando um ativo existente
 * @param {object}   form   - `{ tipo, nome, taxa, valor, rendimento, mesInicio }`
 * @param {object}   [derivado] - leitura do ativo em edição:
 *   `{ rendimentoCalculado, indexador, rendimento, rendimentoLiquido }`
 * @param {Function} onChangeCampo - (campo, valor) => void
 * @param {Function} onSalvar
 * @param {Function} onFechar
 * @param {boolean}  salvando
 * @param {boolean}  [congelado] - valor e rendimento não se movem até a etapa 2 (RP-12)
 */
export default function ModalInvestimento({
  aberto, edicao = false, form, derivado = null, onChangeCampo, onSalvar, onFechar, salvando = false,
  congelado = false,
}) {
  const campos = form || { tipo: 'CDB', nome: '', taxa: '', valor: '', rendimento: '', mesInicio: '' };
  const alterar = (campo) => (evento) => onChangeCampo?.(campo, evento.target.value);

  // Quem decide se o rendimento é derivado é o backend, que interpretou a taxa gravada —
  // não uma segunda interpretação aqui, que poderia divergir da que vale de fato.
  const rendimentoDerivado = Boolean(derivado && derivado.rendimentoCalculado);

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
          {rendimentoDerivado && (
            <small>Indexador reconhecido: {derivado.indexador}. O rendimento é calculado por esta taxa.</small>
          )}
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
          <small>
            {congelado
              ? 'Este valor fica como está enquanto os aportes em ativos estiverem pausados.'
              : 'O saldo vem das transações de aporte. Use “Aportar” para movimentá-lo.'}
          </small>
        )}
      </FormGroup>

      {edicao && (
        <FormGroup>
          <label htmlFor="inv-rendimento">
            {rendimentoDerivado ? 'Rendimento acumulado (R$) — derivado da taxa' : 'Rendimento acumulado (R$)'}
          </label>
          <input
            id="inv-rendimento"
            type="number" min="0" step="0.01" placeholder="0,00"
            value={rendimentoDerivado ? (derivado.rendimento ?? '') : (campos.rendimento ?? '')}
            readOnly={rendimentoDerivado}
            disabled={rendimentoDerivado}
            onChange={alterar('rendimento')}
          />
          {rendimentoDerivado ? (
            <small>
              {congelado
                ? 'Calculado pela taxa contratada. Fica como está enquanto os investimentos estiverem pausados.'
                : 'Vem da taxa contratada e da curva do indexador — atualiza sozinho.'}
              {Number(derivado.rendimentoLiquido) > 0 && ` Líquido de IR e IOF: ${fmt(derivado.rendimentoLiquido)}.`}
            </small>
          ) : (
            <small>Este ativo não tem indexador reconhecido: informe o rendimento à mão.</small>
          )}
        </FormGroup>
      )}

      <FormActions>
        <button type="button" className="cancel" disabled={salvando} onClick={onFechar}>Cancelar</button>
        <button type="button" className="save" disabled={salvando} onClick={onSalvar}>
          {salvando ? 'Salvando…' : edicao ? 'Salvar' : 'Registrar'}
        </button>
      </FormActions>
    </ModalShell>
  );
}
