// Página: Mes (rota /mes, a principal)
// Responsabilidade: quanto ainda dá para gastar, de quem é o quê, para onde foi, o que há nas contas e o
//   que ainda vai cair. As contas ficam em utils/mes.
// Depende de: hooks (useMesSelecionado, useTransactions, useSincronizacaoBancaria), components/mes

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import styled, { keyframes } from 'styled-components';
import { ArrowDownLeft, ArrowUpRight, Equal, LayoutGrid, List } from 'lucide-react';
import Casca from '../components/base/Casca';
import Botao from '../components/base/Botao';
import { Caminho, Item, Lista, Secao } from '../components/base/Lista';
import Segmento from '../components/base/Segmento';
import { Nota, TituloSecao, Valor } from '../components/base/Texto';
import AvisoFalha from '../components/ui/AvisoFalha';
import ListaPorDia from '../components/lancamentos/ListaPorDia';
import SeletorDeMes from '../components/mes/SeletorDeMes';
import QuantoResta from '../components/mes/QuantoResta';
import Encontro from '../components/mes/Encontro';
import ParaOndeFoi from '../components/mes/ParaOndeFoi';
import BancoParado from '../components/mes/BancoParado';
import SaldosEFaturas from '../components/mes/SaldosEFaturas';
import LimitesDoMes from '../components/mes/LimitesDoMes';
import { diaPorExtenso } from '../utils/lancamentos';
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
import { linhaViva } from '../motion/efeitos';
import { limparExtratos } from '../services/extratos';
import { AMPLO } from '../styles/tokens';
import { getSubscriptions } from '../services/subscriptionService';
import { listarVencimentos } from '../services/vencimentos';
import { calcularTotais } from '../utils/movimentos';
import {
  assinaturasPrevistas, dividirGastos, montarCategorias, montarEhDe, nomeDoMes, quantoDaParaGastar, reservarMural,
} from '../utils/mes';

const RECENTES = 6;
const FORMATOS = [
  { valor: 'blocos', nome: 'Blocos', icone: <LayoutGrid size={18} aria-hidden="true" /> },
  { valor: 'linhas', nome: 'Linhas', icone: <List size={18} aria-hidden="true" /> },
];

const Topo = styled.div`
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0 var(--e4); padding-top: var(--e3);
`;
const Oi = styled.p`font: 500 20px var(--f-titulo); color: var(--acao);`;
const Heroi = styled.section`
  display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); gap: var(--e8); align-items: center; padding: var(--e4) 0 var(--e7);
  @media (max-width: 900px) { grid-template-columns: minmax(0, 1fr); gap: var(--e6); }
`;
const Colunas = styled.div`
  display: grid; grid-template-columns: minmax(0, 1.9fr) minmax(0, 1fr); gap: var(--e8);
  @media (max-width: 900px) { grid-template-columns: minmax(0, 1fr); gap: var(--e7); }
  @media (min-width: ${AMPLO}) { display: contents; }
`;
/** Na tela grande, o que está nas contas sobe para o lado do resumo, e gastos e lançamentos dividem a linha de baixo. */
const Painel = styled.div`
  @media (min-width: ${AMPLO}) { display: grid; grid-template: auto 1fr / minmax(0, 1fr) clamp(350px, 22vw, 420px); gap: 0 var(--e8); }
`;
const Principal = styled.div`
  display: grid; gap: var(--e7); align-content: start;
  @media (min-width: ${AMPLO}) { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--e8); > :only-child { grid-column: 1 / -1; } }
`;
const Lado = styled.div`
  display: grid; gap: 36px; align-content: start;
  @media (min-width: ${AMPLO}) { grid-area: 1 / 2 / span 2; padding-top: var(--e5); }
`;
const Cabecalho = styled.div`
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: var(--e3) var(--e5); margin-bottom: var(--e4);
`;
const Vazio = styled.div`
  display: grid; justify-items: start; gap: var(--e3); padding: var(--e5); border-radius: var(--raio);
  background: var(--superficie); box-shadow: inset 0 0 0 1px var(--linha);
`;
const pulsar = keyframes`50% { opacity: 0.5; }`;
const Osso = styled.div`
  height: ${(p) => p.$altura}px; border-radius: var(--raio); background: var(--trilho); animation: ${pulsar} 1.6s ease-in-out infinite;
  @media (prefers-reduced-motion: reduce) { animation: none; }
`;
const Conta = styled.dl`
  margin: var(--e2) 0 0;
  div { display: flex; justify-content: space-between; gap: var(--e3); padding: 11px 0; border-top: 1px solid var(--linha); }
  div { align-items: center; ${linhaViva()} }
  dt { display: flex; align-items: center; gap: 10px; color: var(--texto); } dd { margin: 0; }
  dt span { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 9px; background: var(--trilho); color: var(--texto); }
  div:last-child { dt { font-weight: 700; color: var(--titulo); } dt span { background: var(--mistura); color: var(--tinta); } }
`;

export default function Mes() {
  const { notify, avisar } = useAviso();
  const { hiddenCatLabels } = useFinance();
  const { pessoas, eu, temEspaco, carregando: carregandoEspaco, definirJeito } = useEspaco();
  const selecao = useMesSelecionado();
  const { mes, hoje, ehFuturo } = selecao;
  const ehAtual = mes === hoje.slice(0, 7);

  const { transacoesMes, limites, temDados, erro, loadingMes, fetchMesSelecionado } = useTransactions(mes, { notify });
  const banco = useSincronizacaoBancaria({ onSincronizado: limparExtratos });
  const { contas } = banco;
  const troca = useTrocaDeCategoria();
  const repetidos = useRepetidos();
  useMigracaoDeImportacoes();

  const [quem, setQuem] = useState('');
  const [definindoLimite, setDefinindoLimite] = useState(false);
  // null: carregando. Sem as assinaturas, o valor livre sairia maior do que é.
  const [assinaturas, setAssinaturas] = useState(null);
  const [assinaturasFalharam, setAssinaturasFalharam] = useState(false);
  const [vencimentos, setVencimentos] = useState([]);
  const [muralFalhou, setMuralFalhou] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const carregarAssinaturas = () => setTentativa((n) => n + 1);
  useEffect(() => {
    let vale = true;
    // Juntos, para o resumo não mudar de altura depois de aparecer.
    Promise.allSettled([getSubscriptions(), listarVencimentos()]).then(([lista, mural]) => {
      if (!vale) return;
      setVencimentos(mural.value || []);
      setMuralFalhou(mural.status === 'rejected');
      setAssinaturas(Array.isArray(lista.value) ? lista.value : []);
      setAssinaturasFalharam(lista.status === 'rejected');
    });
    return () => { vale = false; };
  }, [tentativa]);

  // A pessoa filtrada pode sair do espaço com a tela aberta.
  const filtro = pessoas.some((p) => p.id === quem) ? quem : '';
  const ehDe = useMemo(() => montarEhDe(filtro, contas), [filtro, contas]);
  const doFiltro = useMemo(() => transacoesMes.filter(ehDe), [transacoesMes, ehDe]);
  const previstas = useMemo(
    () => assinaturasPrevistas({ assinaturas: assinaturas || [], transacoes: transacoesMes, mes, hoje }),
    [assinaturas, transacoesMes, mes, hoje],
  );
  const conta = useMemo(
    () => quantoDaParaGastar({ transacoes: transacoesMes, limites, previstas, mes, hoje }),
    [transacoesMes, limites, previstas, mes, hoje],
  );
  const mural = useMemo(() => reservarMural({ resta: conta.resta, vencimentos, mes, hoje }), [conta.resta, vencimentos, mes, hoje]);
  const divisao = useMemo(() => dividirGastos({ transacoes: transacoesMes, contas, pessoas }), [transacoesMes, contas, pessoas]);
  const categorias = useMemo(
    () => montarCategorias({ transacoes: doFiltro, limites: filtro ? null : limites, ocultas: hiddenCatLabels }),
    [doFiltro, filtro, limites, hiddenCatLabels],
  );
  const totais = useMemo(() => calcularTotais(doFiltro), [doFiltro]);

  const nome = nomeDoMes(mes, hoje);
  const carregando = !erro && (!temDados || assinaturas === null || carregandoEspaco || banco.carregandoContas || repetidos === null);
  const naLista = (extra = {}) => {
    const busca = new URLSearchParams({ ...(ehAtual ? {} : { mes }), ...(filtro ? { pessoa: filtro } : {}), ...extra });
    return `/lancamentos${busca.size ? `?${busca}` : ''}`;
  };
  const mudarFormato = (formato) => definirJeito({ formato })
    .catch(() => avisar('Não foi possível guardar o formato. Tente de novo.', { tipo: 'erro' }));

  return (
    <Casca titulo="Mês">
      <Topo><Oi>Oi, {eu?.curto}</Oi><SeletorDeMes selecao={selecao} /></Topo>

      {erro && (
        <AvisoFalha onTentar={() => fetchMesSelecionado({ skipCache: true })} tentando={loadingMes}>
          {temDados ? `Não foi possível atualizar ${nome}. Os números abaixo são os últimos carregados.` : `Não foi possível carregar ${nome}.`}
        </AvisoFalha>
      )}

      {carregando && (
        <Heroi role="status" aria-label={`Carregando ${nome}`}><Osso $altura={260} /><Osso $altura={300} /></Heroi>
      )}

      {temDados && !carregando && (
        <Painel>
          <Heroi aria-label="Resumo do mês">
            <div>
              <QuantoResta conta={conta} pago={divisao.pago} pessoas={pessoas} mes={mes} hoje={hoje} mural={mural} aoDefinirLimite={() => setDefinindoLimite(true)} />
              {assinaturasFalharam && ehAtual && (
                <AvisoFalha onTentar={carregarAssinaturas}>Não foi possível conferir as assinaturas, então o que ainda vai cair não está descontado.</AvisoFalha>
              )}
              {muralFalhou && !assinaturasFalharam && ehAtual && (
                <AvisoFalha onTentar={carregarAssinaturas}>Não foi possível conferir as contas do mural.</AvisoFalha>
              )}
              {ehAtual && <BancoParado conexoes={banco.conexoes} />}
              {ehAtual && repetidos?.length > 0 && (
                <Nota>
                  {repetidos.length === 1 ? 'Um gasto pode estar contado duas vezes.' : `${repetidos.length} gastos podem estar contados duas vezes.`}{' '}
                  <Link to="/lancamentos">Conferir</Link>
                </Nota>
              )}
            </div>
            <Encontro pessoas={pessoas} divisao={divisao} foco={filtro} />
          </Heroi>

          <Colunas>
            <Principal>
              <section aria-labelledby="para-onde">
                <Cabecalho>
                  <TituloSecao id="para-onde">{ehFuturo ? 'Em quê' : 'Para onde foi'}</TituloSecao>
                  <Segmento rotulo="Formato" opcoes={FORMATOS} valor={eu.formato} aoMudar={mudarFormato} />
                </Cabecalho>
                {temEspaco && (
                  <Cabecalho>
                    <Segmento
                      rotulo="De quem" valor={filtro} aoMudar={setQuem}
                      opcoes={[{ valor: '', nome: 'Nós dois' }, ...pessoas.map((p) => ({ valor: p.id, nome: p.curto }))]}
                    />
                  </Cabecalho>
                )}
                {categorias.length > 0 ? (
                  <ParaOndeFoi
                    categorias={categorias} formato={eu.formato} pessoas={pessoas} comLimite={!filtro && !ehFuturo}
                    enderecoDe={(chave) => naLista({ categoria: chave })}
                  />
                ) : (
                  <Vazio>
                    <p>
                      {filtro ? `${pessoas.find((p) => p.id === filtro).curto} não tem gastos em ${nome}.` : `Ainda não há gastos em ${nome}.`}
                      {ehAtual && !filtro && (contas.length ? ' Eles chegam sozinhos do banco. Você também pode importar um extrato em PDF ou usar o botão Lançar.' : ' Conecte um banco para eles chegarem sozinhos, importe um extrato em PDF ou use o botão Lançar.')}
                    </p>
                    {ehAtual && !filtro && (
                      <Botao as={Link} to="/lancamentos">Importar um extrato</Botao>
                    )}
                  </Vazio>
                )}
              </section>

              {doFiltro.length > 0 && (
                <section aria-labelledby="ultimos">
                  <Cabecalho style={{ marginBottom: 0 }}>
                    <TituloSecao id="ultimos">Últimos lançamentos</TituloSecao>
                    <Botao as={Link} to={naLista()}>Ver todos</Botao>
                  </Cabecalho>
                  <ListaPorDia lancamentos={doFiltro.slice(0, RECENTES)} contas={contas} aoTrocarCategoria={troca.abrir} />
                </section>
              )}
            </Principal>

            <Lado>
              <SaldosEFaturas banco={banco} ehDe={ehDe} />

              {previstas.filter(ehDe).length > 0 && (
                <Secao aria-labelledby="vai-cair">
                  <TituloSecao id="vai-cair">Ainda vai cair</TituloSecao>
                  <Nota>Assinaturas deste mês que ainda não apareceram nos lançamentos.</Nota>
                  <Lista>
                    {previstas.filter(ehDe).map((p) => (
                      <Item key={p.id}>
                        <div><strong>{p.nome}</strong><small>{p.dia < hoje ? 'Era esperada em' : 'Dia'} {diaPorExtenso(p.dia, hoje)}</small></div>
                        <div><Valor>{fmtCurrency(p.valor)}</Valor></div>
                      </Item>
                    ))}
                  </Lista>
                  <Caminho to="/assinaturas">Ver assinaturas</Caminho>
                </Secao>
              )}

              {!ehFuturo && (
                <Secao aria-labelledby="entrou-saiu">
                  <TituloSecao id="entrou-saiu">Entrou e saiu</TituloSecao>
                  <Conta>
                    <div><dt><span><ArrowDownLeft size={17} aria-hidden="true" /></span>Entrou</dt><dd><Valor>{fmtCurrency(totais.receitas)}</Valor></dd></div>
                    <div><dt><span><ArrowUpRight size={17} aria-hidden="true" /></span>Saiu</dt><dd><Valor>{fmtCurrency(totais.despesas)}</Valor></dd></div>
                    <div><dt><span><Equal size={17} aria-hidden="true" /></span>Resultado</dt><dd><Valor>{fmtCurrency(totais.resultado)}</Valor></dd></div>
                  </Conta>
                  <Nota>Transferências e aportes não contam.</Nota>
                </Secao>
              )}
            </Lado>
          </Colunas>
        </Painel>
      )}

      {troca.dialogo}
      {definindoLimite && <LimitesDoMes mes={mes} limites={limites} dois={temEspaco} aoFechar={() => setDefinindoLimite(false)} />}
    </Casca>
  );
}
