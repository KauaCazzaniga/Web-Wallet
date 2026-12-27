// Componente: FormularioAtivo
// Responsabilidade: cadastrar ou editar um ativo próprio. O valor é derivado dos aportes (RI-3) e o
//   rendimento, da taxa quando o servidor a reconhece (RR-1): nenhum dos dois é editável nesses casos.
// Depende de: components/base, services/investments, utils/investimentos

import React, { useState } from 'react';
import styled from 'styled-components';
import Botao from '../base/Botao';
import Campo from '../base/Campo';
import Dialogo, { Acoes } from '../base/Dialogo';
import { Erro, Nota } from '../base/Texto';
import { TIPOS_INVESTIMENTO, atualizarInvestimento, criarInvestimento } from '../../services/investments';
import { nomeDoTipo } from '../../utils/investimentos';
import { competenciaHoje, fmtCurrency } from '../dashboard/dashboardUtils';

const Formulario = styled.form`
  display: grid; grid-template-columns: 1fr 1fr; gap: var(--e4); margin-top: var(--e2); align-items: start;
  > .largo { grid-column: 1 / -1; }
  @media (max-width: 460px) { > * { grid-column: 1 / -1; } }
`;

const formularioDe = (a) => (a
  ? { tipo: a.tipo, nome: a.nome, taxa: a.taxa || '', mesInicio: a.mesInicio || '', valor: '', rendimento: a.rendimentoCalculado ? '' : String(a.rendimento ?? '') }
  : { tipo: 'CDB', nome: '', taxa: '', mesInicio: competenciaHoje(), valor: '', rendimento: '' });

/**
 * @param {object|null} ativo - null para criar
 * @param {(salvo: object) => void} aoSalvar
 */
export default function FormularioAtivo({ ativo, aoSalvar, aoFechar }) {
  const [form, setForm] = useState(() => formularioDe(ativo));
  const [erros, setErros] = useState({});
  const [falha, setFalha] = useState('');
  const [salvando, setSalvando] = useState(false);
  const mudar = (campo) => (e) => { setErros((atuais) => ({ ...atuais, [campo]: undefined })); setForm({ ...form, [campo]: e.target.value }); };
  const comRendimentoAMao = Boolean(ativo) && !ativo.rendimentoCalculado;

  const salvar = async (evento) => {
    evento.preventDefault();
    const encontrados = {};
    if (!form.nome.trim()) encontrados.nome = 'Dê um nome ao ativo.';
    if (!form.mesInicio) encontrados.mesInicio = 'Escolha o mês.';
    if (!ativo && !(Number(form.valor) > 0)) encontrados.valor = 'Digite quanto já está investido.';
    if (comRendimentoAMao && Number(form.rendimento) < 0) encontrados.rendimento = 'O rendimento não pode ser negativo.';
    setErros(encontrados);
    setFalha('');
    if (Object.keys(encontrados).length) return;

    const dados = { tipo: form.tipo, nome: form.nome.trim(), taxa: form.taxa.trim(), mesInicio: form.mesInicio };
    // Na criação o valor é o que já estava investido (RI-6). Na edição, enviá-lo devolve 400.
    if (!ativo) dados.valor = Number(form.valor);
    if (comRendimentoAMao && form.rendimento !== '') dados.rendimento = Number(form.rendimento);
    setSalvando(true);
    try {
      aoSalvar(await (ativo ? atualizarInvestimento(ativo.id, dados) : criarInvestimento(dados)));
    } catch (erro) {
      setFalha(erro?.response?.data?.erro || 'Não foi possível salvar. Confira a internet e tente de novo.');
      setSalvando(false);
    }
  };

  return (
    <Dialogo titulo={ativo ? `Editar ${ativo.nome}` : 'Novo ativo'} aoFechar={aoFechar} bloqueado={salvando}>
      <Formulario noValidate onSubmit={salvar}>
        <div className="largo">
          <Campo rotulo="Nome" erro={erros.nome}>
            <input autoFocus maxLength={120} placeholder="CDB do meu banco" value={form.nome} onChange={mudar('nome')} />
          </Campo>
        </div>
        <Campo rotulo="Tipo">
          <select value={form.tipo} onChange={mudar('tipo')}>
            {TIPOS_INVESTIMENTO.map((t) => <option key={t} value={t}>{nomeDoTipo(t)}</option>)}
          </select>
        </Campo>
        <Campo rotulo="Investido desde" erro={erros.mesInicio}>
          <input type="month" value={form.mesInicio} onChange={mudar('mesInicio')} />
        </Campo>
        <div className="largo">
          <Campo rotulo="Taxa (opcional)" dica="Como está no banco: 110% CDI, IPCA + 6% ou 12% a.a.">
            <input maxLength={60} value={form.taxa} onChange={mudar('taxa')} />
          </Campo>
        </div>
        {!ativo && (
          <Campo rotulo="Quanto já está investido (R$)" erro={erros.valor}>
            <input type="number" inputMode="decimal" min="0.01" step="0.01" placeholder="0,00" value={form.valor} onChange={mudar('valor')} />
          </Campo>
        )}
        {comRendimentoAMao && (
          <Campo rotulo="Rendimento até hoje (R$)" erro={erros.rendimento}>
            <input type="number" inputMode="decimal" min="0" step="0.01" placeholder="0,00" value={form.rendimento} onChange={mudar('rendimento')} />
          </Campo>
        )}
        <div className="largo">
          {ativo && (
            <Nota>
              Os {fmtCurrency(ativo.valor)} investidos vêm dos aportes e não são editados aqui.
              {ativo.rendimentoCalculado && ` O rendimento vem da taxa (${ativo.indexador}).`}
            </Nota>
          )}
          {falha && <Erro role="alert">{falha}</Erro>}
          <Acoes>
            <Botao onClick={aoFechar} disabled={salvando}>Cancelar</Botao>
            <Botao type="submit" $variante="principal" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</Botao>
          </Acoes>
        </div>
      </Formulario>
    </Dialogo>
  );
}
