// Componente: NovoLancamento
// Responsabilidade: lançar à mão um gasto, uma receita ou um aporte, no mês da data escolhida. A tela
//   aberta recarrega sozinha.
// Depende de: components/base, SeletorDestinoInvestimento, services/lancamentos, AvisoContext

import React, { useState } from 'react';
import styled from 'styled-components';
import Botao from '../base/Botao';
import Campo from '../base/Campo';
import Dialogo, { Acoes } from '../base/Dialogo';
import Segmento from '../base/Segmento';
import { Erro } from '../base/Texto';
import OpcoesDeCategoria from './OpcoesDeCategoria';
import SeletorDestinoInvestimento from '../SeletorDestinoInvestimento';
import { useAviso } from '../../contexts/AvisoContext';
import { criarLancamento } from '../../services/lancamentos';
import { CATEGORIA_INVESTIMENTO } from '../../utils/aportes';
import { diaHoje, fmtCurrency, formatarCompetencia } from '../dashboard/dashboardUtils';

const Formulario = styled.form`
  display: grid; grid-template-columns: 1fr 1fr; gap: var(--e4); margin-top: var(--e2);
  > .largo { grid-column: 1 / -1; }
  @media (max-width: 460px) { > * { grid-column: 1 / -1; } }
`;

const TIPOS = [{ valor: 'despesa', nome: 'Saiu' }, { valor: 'receita', nome: 'Entrou' }];
const CATEGORIA_PADRAO = { despesa: 'Alimentação', receita: 'Salário' };

/** @returns {Record<string, string>} erro por campo; vazio se está tudo certo */
const conferir = (form, destino) => {
  const erros = {};
  if (!(Number(form.valor) > 0)) erros.valor = 'Digite um valor maior que zero.';
  if (!form.descricao.trim()) erros.descricao = 'Diga o que foi, por exemplo "Feira".';
  if (!form.data) erros.data = 'Escolha a data.';
  else if (form.data > diaHoje()) erros.data = 'Escolha uma data até hoje.';
  // RW-1: aporte sem destino não é aceito.
  if (form.categoria === CATEGORIA_INVESTIMENTO && !destino) erros.destino = 'Escolha onde o dinheiro foi investido.';
  return erros;
};

/** @param {{ dataInicial?: string, aoFechar: () => void }} props - `dataInicial` em "YYYY-MM-DD" */
export default function NovoLancamento({ dataInicial, aoFechar }) {
  const { avisar } = useAviso();
  const [form, setForm] = useState(() => ({ tipo: 'despesa', valor: '', descricao: '', categoria: 'Alimentação', data: dataInicial || diaHoje() }));
  const [destino, setDestino] = useState(null);
  const [erros, setErros] = useState({});
  const [falha, setFalha] = useState('');
  const [salvando, setSalvando] = useState(false);

  const mudar = (campo) => (e) => { setErros((atuais) => ({ ...atuais, [campo]: undefined })); setForm({ ...form, [campo]: e.target.value }); };
  const mudarTipo = (tipo) => setForm({
    ...form, tipo,
    // Só troca a categoria que a pessoa ainda não escolheu.
    categoria: form.categoria === CATEGORIA_PADRAO[form.tipo] ? CATEGORIA_PADRAO[tipo] : form.categoria,
  });

  const salvar = async (evento) => {
    evento.preventDefault();
    const encontrados = conferir(form, destino);
    setErros(encontrados);
    setFalha('');
    if (Object.keys(encontrados).length) return;
    setSalvando(true);
    try {
      const competencia = await criarLancamento({ ...form, ...(form.categoria === CATEGORIA_INVESTIMENTO ? destino : {}) });
      avisar(`${form.descricao.trim()}, ${fmtCurrency(form.valor)}: lançado em ${formatarCompetencia(competencia).toLowerCase()}.`);
      aoFechar();
    } catch (erro) {
      setFalha(erro?.response?.data?.erro || 'Não foi possível salvar. Confira a internet e tente de novo.');
      setSalvando(false);
    }
  };

  return (
    <Dialogo titulo="Novo lançamento" aoFechar={aoFechar} bloqueado={salvando}>
      <Formulario noValidate onSubmit={salvar}>
        <div className="largo"><Segmento rotulo="Tipo" opcoes={TIPOS} valor={form.tipo} aoMudar={mudarTipo} /></div>
        <Campo rotulo="Valor (R$)" erro={erros.valor}>
          <input autoFocus type="number" inputMode="decimal" min="0.01" step="0.01" placeholder="0,00" value={form.valor} onChange={mudar('valor')} />
        </Campo>
        <Campo rotulo="Data" erro={erros.data}>
          <input type="date" max={diaHoje()} value={form.data} onChange={mudar('data')} />
        </Campo>
        <div className="largo">
          <Campo rotulo="O que foi" erro={erros.descricao}>
            <input type="text" maxLength={200} value={form.descricao} onChange={mudar('descricao')} />
          </Campo>
        </div>
        <div className="largo">
          <Campo rotulo="Categoria">
            <select value={form.categoria} onChange={mudar('categoria')}><OpcoesDeCategoria atual={form.categoria} /></select>
          </Campo>
        </div>
        {form.categoria === CATEGORIA_INVESTIMENTO && (
          <div className="largo">
            <SeletorDestinoInvestimento onChange={(d) => { setDestino(d); setErros((atuais) => ({ ...atuais, destino: undefined })); }} />
            {erros.destino && <Erro role="alert">{erros.destino}</Erro>}
          </div>
        )}
        <div className="largo">
          {falha && <Erro role="alert">{falha}</Erro>}
          <Acoes>
            <Botao onClick={aoFechar} disabled={salvando}>Cancelar</Botao>
            <Botao type="submit" $variante="principal" disabled={salvando}>{salvando ? 'Salvando…' : 'Lançar'}</Botao>
          </Acoes>
        </div>
      </Formulario>
    </Dialogo>
  );
}
