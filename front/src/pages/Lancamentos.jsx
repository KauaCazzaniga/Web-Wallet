// Página: Lancamentos (rota /lancamentos)
// Responsabilidade: tudo que entrou e saiu no mês, por dia: buscar, filtrar, trocar a categoria, editar e
//   excluir os próprios, e importar extrato.
// Depende de: hooks (useMesSelecionado, useTransactions, useTrocaDeCategoria), components/lancamentos

import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import { Pencil, Trash2 } from 'lucide-react';
import Casca from '../components/base/Casca';
import Botao, { BotaoIcone } from '../components/base/Botao';
import Campo from '../components/base/Campo';
import Dialogo, { Acoes } from '../components/base/Dialogo';
import Segmento from '../components/base/Segmento';
import { Nota, TituloTela } from '../components/base/Texto';
import AvisoFalha from '../components/ui/AvisoFalha';
import CategoriasAprendidas from '../components/lancamentos/CategoriasAprendidas';
import EditarLancamento from '../components/lancamentos/EditarLancamento';
import ImportarExtrato from '../components/lancamentos/ImportarExtrato';
import ListaPorDia from '../components/lancamentos/ListaPorDia';
import Repetidos from '../components/lancamentos/Repetidos';
import SeletorDeMes from '../components/mes/SeletorDeMes';
import { fmtCurrency } from '../components/dashboard/dashboardUtils';
import { useFinance } from '../context/FinanceContext';
import { useAviso } from '../contexts/AvisoContext';
import { useEspaco } from '../contexts/EspacoContext';
import { useMesSelecionado } from '../hooks/useMesSelecionado';
import { useMigracaoDeImportacoes } from '../hooks/useMigracaoDeImportacoes';
import { useRepetidos } from '../hooks/useRepetidos';
import { useSincronizacaoBancaria } from '../hooks/useSincronizacaoBancaria';
import { useTransactions } from '../hooks/useTransactions';
import { useTrocaDeCategoria } from '../hooks/useTrocaDeCategoria';
import { limparExtratos } from '../services/extratos';
import { AMPLO } from '../styles/tokens';
import { rotuloConta } from '../utils/contas';
import { filtrarLancamentos } from '../utils/lancamentos';
import { grupoDaCategoria, nomeDoGrupo, nomeDoMes } from '../utils/mes';
import { calcularTotais, ehDespesa } from '../utils/movimentos';

const POR_VEZ = 60;
const NATUREZAS = [{ valor: '', nome: 'Tudo' }, { valor: 'saida', nome: 'Saídas' }, { valor: 'entrada', nome: 'Entradas' }];

const Topo = styled.div`padding: 28px 0 var(--e5); > p { max-width: 70ch; margin-top: 6px; text-wrap: pretty; }`;
const Barra = styled.div`
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--e3) var(--e4); margin-bottom: var(--e4);
  > div { display: flex; flex-wrap: wrap; gap: var(--e2) var(--e3); }
`;
const Filtros = styled.div`
  display: grid; grid-template-columns: 1.4fr 1fr 1fr; gap: var(--e3); margin-bottom: var(--e4);
  @media (max-width: 760px) { grid-template-columns: 1fr 1fr; > :first-child { grid-column: 1 / -1; } }
`;
/** Na tela grande, o que filtra fica à esquerda e acompanha a rolagem: a lista ganha a altura toda. */
const Painel = styled.div`
  @media (min-width: ${AMPLO}) {
    display: grid; grid-template-columns: 330px minmax(0, 1fr); gap: var(--e8); align-items: start;
    > :first-child { position: sticky; top: var(--e5); }
    ${Filtros} { grid-template-columns: minmax(0, 1fr); gap: var(--e4); }
  }
`;
const Resumo = styled.div`display: flex; flex-wrap: wrap; align-items: center; gap: 0 var(--e3); min-height: 44px;`;

/** Categorias presentes no mês, com o nome da tela Mês, em ordem alfabética. */
const categoriasDoMes = (lancamentos, ocultas) => {
  const chaves = new Set(lancamentos.map((l) => (ehDespesa(l) ? grupoDaCategoria(l.categoria, ocultas) : l.categoria)));
  return [...chaves].map((chave) => ({ chave, nome: nomeDoGrupo(chave) })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
};

export default function Lancamentos() {
  const { notify } = useAviso();
  const { hiddenCatLabels } = useFinance();
  const { pessoas, eu, outra, temEspaco, carregando: carregandoEspaco } = useEspaco();
  const selecao = useMesSelecionado();
  const { mes, hoje } = selecao;
  const nome = nomeDoMes(mes, hoje);

  const {
    transacoesMes, temDados, erro, loadingMes, saving, delConfirm,
    fetchMesSelecionado, editTransaction, requestDelete, cancelDelete, confirmDelete,
  } = useTransactions(mes, { notify });
  const { contas, conexoes } = useSincronizacaoBancaria({ onSincronizado: limparExtratos });
  const troca = useTrocaDeCategoria();
  const repetidos = useRepetidos();
  useMigracaoDeImportacoes();

  const [busca, setBusca] = useState('');
  // Os filtros, menos a busca, ficam no endereço: a tela Mês chega aqui já filtrada.
  const [endereco, setEndereco] = useSearchParams();
  const filtros = {
    natureza: NATUREZAS.some((n) => n.valor === endereco.get('natureza')) ? endereco.get('natureza') : '',
    pessoa: endereco.get('pessoa') || '', categoria: endereco.get('categoria') || '', conta: endereco.get('conta') || '',
  };
  const [mostrando, setMostrando] = useState(POR_VEZ);
  const [editando, setEditando] = useState(null);
  const [vendoAprendidas, setVendoAprendidas] = useState(false);

  const filtrar = (mudancas) => {
    setMostrando(POR_VEZ);
    setEndereco((atual) => {
      const novo = new URLSearchParams(atual);
      Object.entries(mudancas).forEach(([chave, valor]) => { if (valor) novo.set(chave, valor); else novo.delete(chave); });
      return novo;
    }, { replace: true });
  };

  const { natureza, pessoa, categoria, conta } = filtros;
  const visiveis = useMemo(
    () => filtrarLancamentos(transacoesMes, { busca, natureza, pessoa, categoria, conta }, { contas, ocultas: hiddenCatLabels }),
    [transacoesMes, busca, natureza, pessoa, categoria, conta, contas, hiddenCatLabels],
  );
  const categorias = useMemo(
    () => categoriasDoMes(filtrarLancamentos(transacoesMes, { natureza }), hiddenCatLabels),
    [transacoesMes, natureza, hiddenCatLabels],
  );
  const { receitas, despesas } = useMemo(() => calcularTotais(visiveis), [visiveis]);
  const temFiltro = Boolean(busca || natureza || pessoa || categoria || conta);
  const alvo = delConfirm.open ? transacoesMes.find((t) => t._id === delConfirm.id) : null;

  // Editar e excluir são só de quem lançou (EC-4). Sem o campo, é dado antigo da própria pessoa.
  const acoesDe = (l) => (!l.usuario_id || String(l.usuario_id) === eu?.id) && (
    <>
      <BotaoIcone aria-label={`Editar ${l.descricao}`} onClick={() => setEditando(l)}><Pencil size={18} aria-hidden="true" /></BotaoIcone>
      <BotaoIcone aria-label={`Excluir ${l.descricao}`} onClick={() => requestDelete(l)}><Trash2 size={18} aria-hidden="true" /></BotaoIcone>
    </>
  );
  const salvarEdicao = async (alteracoes) => {
    if (await editTransaction(editando._id, alteracoes)) setEditando(null);
  };

  return (
    <Casca titulo="Lançamentos">
      <Topo>
        <TituloTela>Lançamentos</TituloTela>
        <p>Toque na categoria para trocar. O app aprende e repete nos próximos do mesmo lugar.</p>
        {outra && <Nota>Nos lançamentos de {outra.curto}, você pode trocar a categoria. Editar e excluir fica com quem lançou.</Nota>}
      </Topo>

      <Painel>
      <div>
      <Barra>
        <SeletorDeMes selecao={selecao} />
        <div>
          <ImportarExtrato temConexaoBancaria={conexoes.length > 0} />
          <Botao $variante="texto" onClick={() => setVendoAprendidas(true)}>Categorias aprendidas</Botao>
        </div>
      </Barra>
      <Barra>
        <div>
          {temEspaco && (
            <Segmento
              rotulo="De quem" valor={pessoa} aoMudar={(valor) => filtrar({ pessoa: valor })}
              opcoes={[{ valor: '', nome: 'Nós dois' }, ...pessoas.map((p) => ({ valor: p.id, nome: p.curto }))]}
            />
          )}
          <Segmento rotulo="Entrou ou saiu" valor={natureza} aoMudar={(valor) => filtrar({ natureza: valor })} opcoes={NATUREZAS} />
        </div>
      </Barra>
      <Filtros role="search" aria-label="Buscar e filtrar lançamentos">
        <Campo rotulo={`Buscar em ${nome}`}>
          <input type="search" value={busca} onChange={(e) => { setMostrando(POR_VEZ); setBusca(e.target.value); }} />
        </Campo>
        <Campo rotulo="Categoria">
          <select value={categoria} onChange={(e) => filtrar({ categoria: e.target.value })}>
            <option value="">Todas</option>
            {categoria && !categorias.some((c) => c.chave === categoria) && <option value={categoria}>{nomeDoGrupo(categoria)}</option>}
            {categorias.map((c) => <option key={c.chave} value={c.chave}>{c.nome}</option>)}
          </select>
        </Campo>
        <Campo rotulo="Conta">
          <select value={conta} onChange={(e) => filtrar({ conta: e.target.value })}>
            <option value="">Todas</option>
            {contas.map((c) => <option key={c._id} value={c._id}>{rotuloConta(c)}</option>)}
            <option value="sem">Sem conta (à mão ou PDF)</option>
          </select>
        </Campo>
      </Filtros>
      </div>

      <div>
      {erro && (
        <AvisoFalha onTentar={() => fetchMesSelecionado({ skipCache: true })} tentando={loadingMes}>
          {temDados ? `Não foi possível atualizar ${nome}. A lista abaixo é a última carregada.` : `Não foi possível carregar ${nome}.`}
        </AvisoFalha>
      )}
      {!erro && (!temDados || carregandoEspaco) && <p role="status">Carregando os lançamentos de {nome}…</p>}

      {temDados && !carregandoEspaco && (
        <>
          <Repetidos repetidos={repetidos} contas={contas} />
          <Resumo>
            <Nota role="status">
              {visiveis.length === 1 ? '1 lançamento' : `${visiveis.length} lançamentos`}
              {visiveis.length > 0 && {
                '': `. Entrou ${fmtCurrency(receitas)}, saiu ${fmtCurrency(despesas)}`,
                saida: `. Saiu ${fmtCurrency(despesas)}, sem contar transferências`,
                entrada: `. Entrou ${fmtCurrency(receitas)}, sem contar transferências`,
              }[natureza]}
            </Nota>
            {temFiltro && <Botao $variante="texto" onClick={() => { setBusca(''); filtrar({ natureza: '', pessoa: '', categoria: '', conta: '' }); }}>Limpar filtros</Botao>}
          </Resumo>
          {visiveis.length === 0 && (
            <p>{temFiltro ? 'Nada com esses filtros. Tente outra palavra ou limpe os filtros.' : `Nenhum lançamento em ${nome}. Use o botão Lançar ou importe um extrato em PDF.`}</p>
          )}
          <ListaPorDia lancamentos={visiveis.slice(0, mostrando)} contas={contas} aoTrocarCategoria={troca.abrir} acoesDe={acoesDe} />
          {visiveis.length > mostrando && (
            <Acoes style={{ justifyContent: 'center' }}>
              <Botao onClick={() => setMostrando((n) => n + POR_VEZ)}>Mostrar mais ({visiveis.length - mostrando})</Botao>
            </Acoes>
          )}
        </>
      )}
      </div>
      </Painel>

      {troca.dialogo}
      {vendoAprendidas && <CategoriasAprendidas aoFechar={() => setVendoAprendidas(false)} />}
      {editando && <EditarLancamento key={editando._id} lancamento={editando} doCartao={contas.some((c) => String(c._id) === String(editando.contaId) && c.tipo === 'cartao')} salvando={saving} aoSalvar={salvarEdicao} aoFechar={() => setEditando(null)} />}
      {alvo && (
        <Dialogo titulo="Excluir este lançamento?" aoFechar={cancelDelete}>
          <p style={{ margin: 0 }}>{alvo.descricao}, {fmtCurrency(alvo.valor)}. Ele sai das contas do mês e não volta na próxima atualização do banco. Não dá para desfazer.</p>
          <Acoes>
            <Botao onClick={cancelDelete}>Manter</Botao>
            <Botao $variante="perigo" onClick={confirmDelete}>Excluir</Botao>
          </Acoes>
        </Dialogo>
      )}
    </Casca>
  );
}
