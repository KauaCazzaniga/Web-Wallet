// Página: Relatorios (rota /relatorios)
// Responsabilidade: quanto gastamos, em quê e quem, em vários meses. As contas ficam em utils/relatorio.
// Depende de: services/extratos, services/pluggy (contas conjuntas), components/relatorios

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import styled from 'styled-components';
import Casca from '../components/base/Casca';
import Botao from '../components/base/Botao';
import Campo from '../components/base/Campo';
import { Caminho, Secao } from '../components/base/Lista';
import Segmento from '../components/base/Segmento';
import { Nota, TituloSecao, TituloTela, Valor } from '../components/base/Texto';
import AvisoFalha from '../components/ui/AvisoFalha';
import EmQue from '../components/relatorios/EmQue';
import GastosPorMes from '../components/relatorios/GastosPorMes';
import MesAMes from '../components/relatorios/MesAMes';
import Mudanca from '../components/relatorios/Mudanca';
import { diaHoje, fmtCurrency, formatarCompetencia } from '../components/dashboard/dashboardUtils';
import { useFinance } from '../context/FinanceContext';
import { useEspaco } from '../contexts/EspacoContext';
import { marcaTexto } from '../motion/efeitos';
import { aoLimparExtratos, carregarMeses } from '../services/extratos';
import { listarContas } from '../services/pluggy';
import { nomeDoMes } from '../utils/mes';
import { corDe } from '../utils/pessoas';
import { listarNomesDeMeses, mesesAte, montarRelatorio, somarMeses } from '../utils/relatorio';

const PERIODOS = [{ valor: '3', nome: '3 meses' }, { valor: '6', nome: '6 meses' }, { valor: '12', nome: '12 meses' }];
/** Até onde dá para voltar no seletor. */
const MESES_ATRAS = 36;

const Topo = styled.div`
  display: flex; flex-wrap: wrap; align-items: end; gap: var(--e3) var(--e5); padding: 28px 0 var(--e5);
  > h1 { flex-basis: 100%; }
  label { font-size: var(--t-mini); } select { width: auto; min-width: 190px; }
  @media (max-width: 760px) { > :last-child { width: 100%; select { width: 100%; } } }
`;
const Heroi = styled.section`
  display: grid; grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.2fr); gap: var(--e8); align-items: center; padding-bottom: var(--e7);
  @media (max-width: 900px) { grid-template-columns: minmax(0, 1fr); gap: var(--e5); }
`;
const Quanto = styled.div`
  display: grid; justify-items: start; gap: var(--e2);
  h2 { margin: 0; font: 400 var(--t-destaque) / 1.4 var(--f-texto); color: var(--texto); text-wrap: balance; }
  > strong { margin-bottom: var(--e2); font: 500 clamp(36px, 5vw, 52px) / 1.1 var(--f-titulo); letter-spacing: -0.02em; color: var(--titulo); ${marcaTexto} }
  > p { margin: 0; }
  > .acoes { display: flex; flex-wrap: wrap; align-items: center; gap: 0 var(--e4); }
`;
const Legenda = styled.dl`
  display: flex; flex-wrap: wrap; gap: var(--e2) var(--e5); margin: 0 0 var(--e4);
  dt { display: flex; align-items: center; gap: 6px; font-size: var(--t-mini); color: var(--apagado); }
  i { width: 12px; height: 12px; border-radius: 4px; box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--titulo) 25%, transparent); }
  dd { margin: 0; font: 500 17px / 1.4 var(--f-titulo); color: var(--titulo); }
`;
const Avisos = styled.div`display: grid; gap: var(--e3); &:not(:empty) { margin-bottom: var(--e5); }`;
const Colunas = styled.div`
  display: grid; grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.2fr); gap: var(--e8); align-items: start;
  > section { gap: var(--e3); }
  @media (max-width: 1000px) { grid-template-columns: minmax(0, 1fr); gap: var(--e7); }
`;

export default function Relatorios() {
  const { hiddenCatLabels } = useFinance();
  const { pessoas, temEspaco, carregando: carregandoEspaco } = useEspaco();
  const hoje = diaHoje();
  const atual = hoje.slice(0, 7);

  const [quantos, setQuantos] = useState('6');
  const [fim, setFim] = useState(atual);
  const periodo = `${quantos}/${fim}`;
  // Guarda a que período os meses pertencem: enquanto for outro, a tela está carregando.
  const [carga, setCarga] = useState({ periodo: null, meses: [] });
  const [contas, setContas] = useState(null);
  const [contasFalharam, setContasFalharam] = useState(false);
  const [tentando, setTentando] = useState(false);
  const [quem, setQuem] = useState('');
  const [mesFocado, setMesFocado] = useState(null);

  // Trocar o período rápido dispara duas cargas: só a última vale.
  const pedidoRef = useRef(0);
  const carregar = useCallback(() => {
    const pedido = ++pedidoRef.current;
    Promise.all([
      carregarMeses(mesesAte(fim, Number(quantos))),
      // Sem as contas não se sabe o que é conta conjunta: a tela avisa em vez de dividir errado calada.
      listarContas().then((r) => r?.contas || [], () => null),
    ]).then(([meses, lista]) => {
      if (pedido !== pedidoRef.current) return;
      setCarga({ periodo, meses });
      setContas(lista || []);
      setContasFalharam(!lista);
      setTentando(false);
    });
  }, [fim, quantos, periodo]);
  useEffect(() => { carregar(); return aoLimparExtratos(carregar); }, [carregar]);

  const filtro = pessoas.some((p) => p.id === quem) ? quem : '';
  const relatorio = useMemo(
    () => montarRelatorio({ meses: carga.meses, contas: contas || [], pessoas, filtro, hoje, ocultas: hiddenCatLabels }),
    [carga, contas, pessoas, filtro, hoje, hiddenCatLabels],
  );
  const { linhas, total, media } = relatorio;

  const carregando = carga.periodo !== periodo || carregandoEspaco;
  const semDados = linhas.filter((l) => l.semDados).map((l) => l.mes);
  const desatualizados = carga.meses.filter((m) => m.falhou && m.extrato).map((m) => m.competencia);
  const nadaCarregou = linhas.length > 0 && semDados.length === linhas.length;
  const semLancamentos = !nadaCarregou && linhas.every((l) => l.semDados || l.vazio);
  const foco = linhas.find((l) => l.mes === mesFocado && !l.semDados) || null;
  const visto = foco || total;

  const pessoa = pessoas.find((p) => p.id === filtro);
  const gastou = pessoa ? `${pessoa.curto} gastou` : temEspaco ? 'vocês gastaram' : 'você gastou';
  const nome = (mes) => nomeDoMes(mes, hoje);
  const partes = temEspaco && !filtro
    ? [
      { nome: `Só ${pessoas[0].curto}`, cor: corDe(pessoas[0], 'forte'), valorDe: (l) => l.so[pessoas[0].id] },
      { nome: 'Casa', cor: 'var(--casa)', valorDe: (l) => l.casa },
      { nome: `Só ${pessoas[1].curto}`, cor: corDe(pessoas[1], 'forte'), valorDe: (l) => l.so[pessoas[1].id] },
    ]
    : [{ nome: 'Gastos', cor: corDe(pessoa || pessoas[0], 'forte'), valorDe: (l) => l.gasto }];
  const mudarPeriodo = (definir) => (valor) => { setMesFocado(null); definir(valor); };

  return (
    <Casca titulo="Relatórios">
      <Topo>
        <TituloTela>Relatórios</TituloTela>
        {temEspaco && (
          <Segmento
            rotulo="De quem" valor={filtro} aoMudar={setQuem}
            opcoes={[{ valor: '', nome: 'Nós dois' }, ...pessoas.map((p) => ({ valor: p.id, nome: p.curto }))]}
          />
        )}
        <Segmento rotulo="Período" opcoes={PERIODOS} valor={quantos} aoMudar={mudarPeriodo(setQuantos)} />
        <div>
          <Campo rotulo="Até">
            <select value={fim} onChange={(e) => mudarPeriodo(setFim)(e.target.value)}>
              {Array.from({ length: MESES_ATRAS }, (_, i) => somarMeses(atual, -i)).map((m) => <option key={m} value={m}>{formatarCompetencia(m)}</option>)}
            </select>
          </Campo>
        </div>
      </Topo>

      {carregando && <p role="status">Carregando os meses...</p>}

      <Avisos>
        {!carregando && (semDados.length > 0 || desatualizados.length > 0) && (
          <AvisoFalha onTentar={() => { setTentando(true); carregar(); }} tentando={tentando}>
            {nadaCarregou ? 'Não foi possível carregar este período.' : (
              <>
                {semDados.length > 0 && `Não foi possível carregar ${listarNomesDeMeses(semDados)}. Os totais não incluem ${semDados.length > 1 ? 'esses meses' : 'esse mês'}. `}
                {desatualizados.length > 0 && `Não foi possível atualizar ${listarNomesDeMeses(desatualizados)}. Os números são os últimos carregados.`}
              </>
            )}
          </AvisoFalha>
        )}
        {!carregando && !nadaCarregou && contasFalharam && temEspaco && (
          <AvisoFalha onTentar={() => { setTentando(true); carregar(); }} tentando={tentando}>
            Não foi possível conferir as contas conjuntas. O que saiu delas aparece como gasto de uma pessoa só.
          </AvisoFalha>
        )}
      </Avisos>

      {!carregando && semLancamentos && (
        <p>{pessoa ? `${pessoa.curto} não tem lançamentos neste período.` : 'Não há lançamentos neste período.'} Escolha outros meses acima.</p>
      )}

      {!carregando && !nadaCarregou && !semLancamentos && (
        <>
          <Heroi aria-label="Quanto gastamos">
            <Quanto aria-live="polite">
              <h2>{foco || linhas.length === 1 ? `Em ${nome((foco || linhas[0]).mes)}, ${gastou}` : `De ${nome(linhas[0].mes)} a ${nome(linhas[linhas.length - 1].mes)}, ${gastou}`}</h2>
              <strong>{fmtCurrency(visto.gasto)}</strong>
              {foco?.mudanca && <p><Mudanca mudanca={foco.mudanca} comPercentual /> {foco.mudanca.valor === 0 ? 'a' : 'que em'} {nome(somarMeses(foco.mes, -1))}.</p>}
              {foco?.emCurso && <p>O mês ainda não acabou.</p>}
              {!foco && media !== null && <p>Em média, <Valor>{fmtCurrency(media)}</Valor> por mês fechado.</p>}
              <p>
                Entraram <Valor>{fmtCurrency(visto.receita)}</Valor> e {visto.resultado < 0 ? 'faltaram' : 'sobraram'}{' '}
                <Valor>{fmtCurrency(Math.abs(visto.resultado))}</Valor>.
              </p>
              {foco && (
                <div className="acoes">
                  <Botao onClick={() => setMesFocado(null)}>Ver o período todo</Botao>
                  <Caminho to={`/mes?mes=${foco.mes}`}>Abrir {nome(foco.mes)}</Caminho>
                </div>
              )}
            </Quanto>
            <div>
              {partes.length > 1 && (
                <Legenda aria-label="Quem gastou">
                  {partes.map((p) => <div key={p.nome}><dt><i style={{ background: p.cor }} />{p.nome}</dt><dd>{fmtCurrency(p.valorDe(visto))}</dd></div>)}
                </Legenda>
              )}
              <GastosPorMes linhas={linhas} partes={partes} foco={foco?.mes || null} aoFocar={setMesFocado} />
              <Nota style={{ marginTop: 8 }}>
                Escolha um mês para ver só ele.
                {partes.length > 1 && ' Casa é o que saiu de conta conjunta, as contas fixas e a categoria Casa.'}
              </Nota>
            </div>
          </Heroi>

          <Colunas>
            <Secao aria-labelledby="em-que">
              <TituloSecao id="em-que">{foco ? `Em quê, em ${nome(foco.mes)}` : 'Em quê'}</TituloSecao>
              {foco?.mudanca && <Nota>Comparado a {nome(somarMeses(foco.mes, -1))}.</Nota>}
              {visto.categorias.length > 0
                ? <EmQue categorias={visto.categorias} total={visto.gasto} pessoas={pessoas} comparando={Boolean(foco?.mudanca)} />
                : <p>Nenhum gasto aqui.</p>}
            </Secao>
            <Secao aria-labelledby="mes-a-mes">
              <TituloSecao id="mes-a-mes">Mês a mês</TituloSecao>
              <MesAMes linhas={linhas} />
              <Nota>Transferências e aportes em investimentos não entram nestas contas.</Nota>
              <Caminho to="/configuracoes#exportar">Baixar em planilha</Caminho>
            </Secao>
          </Colunas>
        </>
      )}
    </Casca>
  );
}
