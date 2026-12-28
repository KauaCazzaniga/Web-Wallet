// Componente: EditarLancamento
// Responsabilidade: editar tipo, categoria, valor e data de um lançamento próprio, incluindo marcar e
//   desmarcar transferência. Envia só o que mudou (ver utils/edicaoTransacao).
// Depende de: components/base, OpcoesDeCategoria, utils/edicaoTransacao

import { useState } from 'react';
import styled from 'styled-components';
import Botao from '../base/Botao';
import Campo from '../base/Campo';
import Dialogo, { Acoes } from '../base/Dialogo';
import Dinheiro from '../base/Dinheiro';
import OpcoesDeCategoria from './OpcoesDeCategoria';
import { CATEGORIA_INVESTIMENTO } from '../../utils/aportes';
import { erroDeValor } from '../../utils/dinheiro';
import { CATEGORIA_TRANSFERENCIA, TIPO_DESPESA, TIPO_DEVOLUCAO, TIPO_RECEITA, TIPO_TRANSFERENCIA } from '../../utils/movimentos';
import {
  aplicarCategoria, aplicarTipo, formularioDe, montarAlteracoes, tiposPermitidos,
} from '../../utils/edicaoTransacao';

const Formulario = styled.form`display: grid; gap: var(--e4); margin-top: var(--e3);`;

const NOMES_DE_TIPO = {
  [TIPO_DESPESA]: 'Despesa',
  [TIPO_RECEITA]: 'Receita',
  [TIPO_DEVOLUCAO]: 'Devolução de um gasto',
  [TIPO_TRANSFERENCIA]: 'Transferência',
};

/**
 * Montar com `key={lancamento._id}`: o formulário nasce do lançamento e não o acompanha depois.
 *
 * @param {object}   lancamento
 * @param {boolean}  [doCartao] - a conta é um cartão: o que entra nele nunca é receita
 * @param {boolean}  salvando
 * @param {(alteracoes: object) => void} aoSalvar - só com os campos que mudaram
 * @param {() => void} aoFechar
 */
export default function EditarLancamento({ lancamento, doCartao = false, salvando = false, aoSalvar, aoFechar }) {
  const [form, setForm] = useState(() => formularioDe(lancamento));
  const [erro, setErro] = useState('');

  const ehTransferencia = form.tipo === TIPO_TRANSFERENCIA;

  const salvar = (evento) => {
    evento.preventDefault();
    if (erroDeValor(form.valor)) { setErro(erroDeValor(form.valor)); return; }
    const alteracoes = montarAlteracoes(lancamento, form);
    if (Object.keys(alteracoes).length === 0) { aoFechar(); return; }
    aoSalvar(alteracoes);
  };

  return (
    <Dialogo titulo="Editar lançamento" aoFechar={aoFechar} bloqueado={salvando}>
      <p style={{ margin: 0 }}>{lancamento.descricao}</p>
      <Formulario noValidate onSubmit={salvar}>
        <Campo
          rotulo="Tipo"
          dica={ehTransferencia
            ? 'Não conta como receita nem despesa.'
            : form.tipo === TIPO_DEVOLUCAO ? 'Diminui o gasto da categoria, no mês em que o dinheiro voltou.'
              : 'Escolha Transferência se o dinheiro só mudou de lugar, como entre as suas contas ou no pagamento da fatura.'}
        >
          <select autoFocus value={form.tipo} onChange={(e) => setForm(aplicarTipo(form, e.target.value))}>
            {tiposPermitidos(lancamento, { doCartao }).map((tipo) => (
              <option key={tipo} value={tipo}>{NOMES_DE_TIPO[tipo]}</option>
            ))}
          </select>
        </Campo>

        <Campo
          rotulo="Categoria"
          dica={ehTransferencia && form.categoria === CATEGORIA_INVESTIMENTO && !lancamento.investimentoRef
            ? 'Conta no aporte do mês, sem alterar o saldo de nenhum ativo.' : undefined}
        >
          <select value={form.categoria} onChange={(e) => setForm(aplicarCategoria(form, e.target.value))}>
            {ehTransferencia
              ? [...new Set([CATEGORIA_TRANSFERENCIA, CATEGORIA_INVESTIMENTO, form.categoria])].map((c) => <option key={c} value={c}>{c}</option>)
              : <OpcoesDeCategoria atual={form.categoria} />}
          </select>
        </Campo>

        <Campo rotulo="Valor (R$)" erro={erro}>
          <Dinheiro value={form.valor} onChange={(e) => { setErro(''); setForm({ ...form, valor: e.target.value }); }} />
        </Campo>

        <Campo rotulo="Data">
          <input type="date" value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} />
        </Campo>

        <Acoes>
          <Botao onClick={aoFechar} disabled={salvando}>Cancelar</Botao>
          <Botao type="submit" $variante="principal" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</Botao>
        </Acoes>
      </Formulario>
    </Dialogo>
  );
}
