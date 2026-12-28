// Componente: NovoLancamento
// Responsabilidade: lançar à mão um gasto, uma receita, a devolução de um gasto ou um aporte, no mês da data escolhida. A tela
//   aberta recarrega sozinha.
// Depende de: components/base, SeletorDestinoInvestimento, services/lancamentos, AvisoContext

import { useState } from 'react';
import styled from 'styled-components';
import Botao from '../base/Botao';
import Campo from '../base/Campo';
import Dialogo, { Acoes } from '../base/Dialogo';
import Dinheiro from '../base/Dinheiro';
import Segmento from '../base/Segmento';
import { Erro, Nota } from '../base/Texto';
import OpcoesDeCategoria from './OpcoesDeCategoria';
import SeletorDestinoInvestimento from '../SeletorDestinoInvestimento';
import { useAviso } from '../../contexts/AvisoContext';
import { criarLancamento } from '../../services/lancamentos';
import { CATEGORIA_INVESTIMENTO } from '../../utils/aportes';
import { erroDeValor, lerReais } from '../../utils/dinheiro';
import { TIPO_DEVOLUCAO, movimentoDoTipo } from '../../utils/movimentos';
import { diaHoje, fmtCurrency, formatarCompetencia } from '../dashboard/dashboardUtils';

const Formulario = styled.form`
  display: grid; grid-template-columns: 1fr 1fr; gap: var(--e4); margin-top: var(--e2);
  > .largo { grid-column: 1 / -1; }
  @media (max-width: 460px) { > * { grid-column: 1 / -1; } }
`;

const TIPOS = [{ valor: 'despesa', nome: 'Saiu' }, { valor: 'receita', nome: 'Entrou' }, { valor: TIPO_DEVOLUCAO, nome: 'Devolução' }];
const CATEGORIA_PADRAO = { despesa: 'Alimentação', receita: 'Salário', [TIPO_DEVOLUCAO]: 'Alimentação' };

/** @returns {Record<string, string>} erro por campo; vazio se está tudo certo */
const conferir = (form, destino) => {
  const erros = {};
  if (erroDeValor(form.valor)) erros.valor = erroDeValor(form.valor);
  if (!form.descricao.trim()) erros.descricao = 'Diga o que foi, por exemplo "Feira".';
  if (!form.data) erros.data = 'Escolha a data.';
  else if (form.data > diaHoje()) erros.data = 'Escolha uma data até hoje.';
  const ehAporte = form.categoria === CATEGORIA_INVESTIMENTO;
  if (ehAporte && form.tipo === TIPO_DEVOLUCAO) erros.categoria = 'Investimento não é gasto. Para tirar dinheiro de um, escolha Entrou.';
  // RW-1: aporte sem destino não é aceito.
  else if (ehAporte && !destino) erros.destino = 'Escolha onde o dinheiro foi investido.';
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
  const mudarTipo = (tipo) => {
    setErros((atuais) => ({ ...atuais, categoria: undefined }));
    // Só troca a categoria que a pessoa ainda não escolheu.
    setForm({ ...form, tipo, categoria: form.categoria === CATEGORIA_PADRAO[form.tipo] ? CATEGORIA_PADRAO[tipo] : form.categoria });
  };

  const salvar = async (evento) => {
    evento.preventDefault();
    const encontrados = conferir(form, destino);
    setErros(encontrados);
    setFalha('');
    if (Object.keys(encontrados).length) return;
    setSalvando(true);
    const valor = lerReais(form.valor);
    try {
      const competencia = await criarLancamento({ ...form, ...movimentoDoTipo(form.tipo), valor, ...(form.categoria === CATEGORIA_INVESTIMENTO ? destino : {}) });
      avisar(`${form.descricao.trim()}, ${fmtCurrency(valor)}: lançado em ${formatarCompetencia(competencia).toLowerCase()}.`);
      aoFechar();
    } catch (erro) {
      setFalha(erro?.response?.data?.erro || 'Não foi possível salvar. Confira a internet e tente de novo.');
      setSalvando(false);
    }
  };

  return (
    <Dialogo titulo="Novo lançamento" aoFechar={aoFechar} bloqueado={salvando}>
      <Formulario noValidate onSubmit={salvar}>
        <div className="largo">
          <Segmento rotulo="Tipo" opcoes={TIPOS} valor={form.tipo} aoMudar={mudarTipo} />
          {form.tipo === TIPO_DEVOLUCAO && <Nota style={{ marginTop: 'var(--e2)' }}>Parte de um gasto que voltou para vocês. Diminui o gasto da categoria.</Nota>}
        </div>
        <Campo rotulo="Valor (R$)" erro={erros.valor}>
          <Dinheiro autoFocus value={form.valor} onChange={mudar('valor')} />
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
          <Campo rotulo="Categoria" erro={erros.categoria}>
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
