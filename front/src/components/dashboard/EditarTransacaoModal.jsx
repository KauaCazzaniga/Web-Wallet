// Componente: EditarTransacaoModal
// Responsabilidade: editar tipo, categoria, valor e data de uma transação, incluindo marcar
//   e desmarcar transferência. Envia só o que mudou (ver utils/edicaoTransacao).
// Depende de: FinanceContext (categorias visíveis), dashboardStyles, utils/edicaoTransacao

import React, { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import { X } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { GASTOS_FIXOS_PREFIX } from '../../constants/gastosFixos';
import { CATEGORIA_INVESTIMENTO } from '../../utils/aportes';
import { CATEGORIA_TRANSFERENCIA, TIPO_DESPESA, TIPO_RECEITA, TIPO_TRANSFERENCIA, ehEstorno } from '../../utils/movimentos';
import {
  aplicarCategoria, aplicarTipo, formularioDe, montarAlteracoes, tiposPermitidos,
} from '../../utils/edicaoTransacao';
import { FormGroup, ModalContent, ModalFooter, ModalHeader, ModalOverlay } from './dashboardStyles';
import { resolveCatDisplay } from './dashboardUtils';

const Dica = styled.p`
  font-size: 0.78rem; line-height: 1.5; color: var(--dash-muted);
`;

const NOMES_DE_TIPO = {
  [TIPO_DESPESA]: 'Despesa',
  [TIPO_RECEITA]: 'Receita',
  [TIPO_TRANSFERENCIA]: 'Transferência',
};

const opcao = (categoria) => {
  const { icon, label } = resolveCatDisplay(categoria);
  return <option key={categoria} value={categoria}>{icon} {label}</option>;
};

/**
 * Montar com `key={transacao._id}`: o formulário nasce da transação e não a acompanha depois.
 *
 * @param {object}   transacao
 * @param {boolean}  salvando
 * @param {Function} onSalvar - (alteracoes) => void, só com os campos que mudaram
 * @param {Function} onFechar
 * @param {Function} notify
 */
export default function EditarTransacaoModal({ transacao, salvando = false, onSalvar, onFechar, notify }) {
  const { visibleCats, visibleCatIcons, visibleGastosFix, customCats } = useFinance();
  const [form, setForm] = useState(() => formularioDe(transacao));
  const dialogoRef = useRef(null);
  // Lido no primeiro render, antes do autoFocus: é o botão que abriu o modal.
  const [origemDoFoco] = useState(() => document.activeElement);
  useEffect(() => () => origemDoFoco?.focus?.(), [origemDoFoco]);

  /** Mantém o Tab dentro do diálogo enquanto ele está aberto. */
  const prenderFoco = (evento) => {
    if (evento.key !== 'Tab') return;
    // `elements` do formulário: campos e botões, sempre na ordem do documento.
    const focaveis = [...dialogoRef.current.elements].filter((el) => !el.disabled);
    const [primeiro, ultimo] = [focaveis[0], focaveis[focaveis.length - 1]];
    const borda = evento.shiftKey ? primeiro : ultimo;
    if (document.activeElement !== borda) return;
    evento.preventDefault();
    (evento.shiftKey ? ultimo : primeiro).focus();
  };

  const estorno = ehEstorno(transacao);
  const ehTransferencia = form.tipo === TIPO_TRANSFERENCIA;
  const personalizadas = customCats.map(({ label }) => label);
  const comuns = visibleCats.filter((c) => !personalizadas.includes(c));
  const oferecidas = ehTransferencia
    ? [CATEGORIA_TRANSFERENCIA, CATEGORIA_INVESTIMENTO]
    : [...comuns, ...visibleGastosFix.map(({ key }) => GASTOS_FIXOS_PREFIX + key), ...personalizadas];

  const salvar = (evento) => {
    evento.preventDefault();
    if (!(Number(form.valor) > 0)) { notify('Informe um valor maior que zero', 'error'); return; }
    const alteracoes = montarAlteracoes(transacao, form);
    if (Object.keys(alteracoes).length === 0) { onFechar(); return; }
    onSalvar(alteracoes);
  };

  return (
    <ModalOverlay onClick={(e) => e.target === e.currentTarget && onFechar()}>
      <ModalContent
        as="form" ref={dialogoRef} noValidate onSubmit={salvar} onKeyDown={prenderFoco}
        role="dialog" aria-modal="true" aria-labelledby="editar-titulo"
      >
        <ModalHeader>
          <h3 id="editar-titulo">Editar transação</h3>
          <button type="button" onClick={onFechar} aria-label="Fechar"><X size={18} aria-hidden="true" /></button>
        </ModalHeader>

        <FormGroup>
          <label htmlFor="edit-desc">Descrição</label>
          <input id="edit-desc" type="text" value={transacao.descricao || ''} disabled />
        </FormGroup>

        <FormGroup>
          <label htmlFor="edit-tipo">Tipo</label>
          <select
            id="edit-tipo" autoFocus value={form.tipo} aria-describedby="edit-tipo-dica"
            onChange={(e) => setForm(aplicarTipo(form, e.target.value))}
          >
            {tiposPermitidos(transacao).map((tipo) => (
              <option key={tipo} value={tipo}>
                {tipo === TIPO_DESPESA && estorno ? 'Estorno' : NOMES_DE_TIPO[tipo]}
              </option>
            ))}
          </select>
          <Dica id="edit-tipo-dica">
            {ehTransferencia
              ? 'Não conta como receita nem despesa.'
              : estorno ? 'O valor devolvido no cartão abate dos gastos da categoria.'
              : 'Escolha Transferência se o dinheiro só mudou de lugar, como entre suas contas ou no pagamento da fatura.'}
          </Dica>
        </FormGroup>

        <FormGroup>
          <label htmlFor="edit-cat">Categoria</label>
          <select
            id="edit-cat" value={form.categoria}
            onChange={(e) => setForm(aplicarCategoria(form, e.target.value))}
          >
            {/* Preserva a categoria atual fora das opções (ex.: assinaturas.* ou removida) */}
            {!oferecidas.includes(form.categoria) && opcao(form.categoria)}
            {ehTransferencia ? oferecidas.map(opcao) : (
              <>
                {comuns.map((c) => <option key={c} value={c}>{visibleCatIcons[c]} {c}</option>)}
                {visibleGastosFix.length > 0 && (
                  <optgroup label="Gastos fixos">
                    {visibleGastosFix.map(({ key, label, icon }) => (
                      <option key={key} value={GASTOS_FIXOS_PREFIX + key}>{icon} {label}</option>
                    ))}
                  </optgroup>
                )}
                {customCats.length > 0 && (
                  <optgroup label="Gastos personalizados">
                    {customCats.map(({ label, icon }) => <option key={label} value={label}>{icon} {label}</option>)}
                  </optgroup>
                )}
              </>
            )}
          </select>
          {ehTransferencia && form.categoria === CATEGORIA_INVESTIMENTO && !transacao.investimentoRef && (
            <Dica>Conta no aporte do mês, sem alterar o saldo de nenhum ativo.</Dica>
          )}
        </FormGroup>

        <FormGroup>
          <label htmlFor="edit-valor">Valor (R$)</label>
          <input
            id="edit-valor" type="number" min="0.01" step="0.01" placeholder="0,00" value={form.valor}
            onChange={(e) => setForm({ ...form, valor: e.target.value })}
          />
        </FormGroup>

        <FormGroup>
          <label htmlFor="edit-data">Data</label>
          <input
            id="edit-data" type="date" value={form.data}
            onChange={(e) => setForm({ ...form, data: e.target.value })}
          />
        </FormGroup>

        <ModalFooter>
          <button type="button" className="cancel" onClick={onFechar} disabled={salvando}>Cancelar</button>
          <button type="submit" className="save" disabled={salvando}>
            {salvando ? 'Salvando...' : 'Salvar'}
          </button>
        </ModalFooter>
      </ModalContent>
    </ModalOverlay>
  );
}
