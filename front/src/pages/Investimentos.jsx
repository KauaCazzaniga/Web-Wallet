// Página: Investimentos (rota /investimentos)
// Responsabilidade: quanto a casa tem investido, de quem é cada ativo e quanto foi aportado por mês.
// Depende de: services/investments, EspacoContext, components/investimentos, utils/investimentos

import React, { useCallback, useEffect, useState } from 'react';
import styled from 'styled-components';
import { Plus } from 'lucide-react';
import Avatar from '../components/base/Avatar';
import Botao from '../components/base/Botao';
import Casca from '../components/base/Casca';
import Dialogo, { Acoes } from '../components/base/Dialogo';
import { Lista, Secao } from '../components/base/Lista';
import Segmento from '../components/base/Segmento';
import { Nota, TituloSecao, TituloTela, Valor } from '../components/base/Texto';
import AvisoFalha from '../components/ui/AvisoFalha';
import AportarEmAtivo from '../components/investimentos/AportarEmAtivo';
import AportesPorMes from '../components/investimentos/AportesPorMes';
import FormularioAtivo from '../components/investimentos/FormularioAtivo';
import LinhaAtivo from '../components/investimentos/LinhaAtivo';
import MetaDoMes from '../components/investimentos/MetaDoMes';
import { competenciaHoje, fmtCurrency } from '../components/dashboard/dashboardUtils';
import { APORTE_ATIVO_PAUSADO, MOTIVO_APORTE_PAUSADO } from '../constants/investimentos';
import { useAviso } from '../contexts/AvisoContext';
import { useEspaco } from '../contexts/EspacoContext';
import { marcaTexto } from '../motion/efeitos';
import { aoLimparExtratos } from '../services/extratos';
import { listarInvestimentos, obterAportesPorCompetencia, obterConfigInvestimento, removerInvestimento } from '../services/investments';
import { AMPLO } from '../styles/tokens';
import { resumirCarteira, totalDoAtivo } from '../utils/investimentos';

const Topo = styled.div`
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: var(--e4); padding: 28px 0 var(--e5);
`;
const Patrimonio = styled.section`
  display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: var(--e5) var(--e8); padding: var(--e2) 0 var(--e7);
  h2 { margin: 0; font: 400 var(--t-destaque) / 1.4 var(--f-texto); color: var(--texto); }
  > div > strong { display: inline-block; margin: 4px 0 var(--e2); font: 500 clamp(36px, 5vw, 52px) / 1.1 var(--f-titulo); letter-spacing: -0.02em; color: var(--titulo); ${marcaTexto} }
  p { margin: 0; }
  dl { display: flex; flex-wrap: wrap; gap: var(--e3) var(--e6); margin: 0; }
  dl > div { display: flex; align-items: center; gap: var(--e3); }
  dt { font-size: var(--t-mini); color: var(--apagado); } dd { margin: 0; font: 500 var(--t-destaque) / 1.4 var(--f-titulo); color: var(--titulo); }
`;
const Colunas = styled.div`
  display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); gap: var(--e8); align-items: start;
  > div { display: grid; gap: var(--e7); }
  @media (max-width: 900px) { grid-template-columns: minmax(0, 1fr); gap: var(--e7); }
  @media (min-width: ${AMPLO}) { grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); }
`;

export default function Investimentos() {
  const { avisar } = useAviso();
  const { pessoas, eu, temEspaco, pessoaDe, carregando: carregandoEspaco } = useEspaco();
  const mesAtual = competenciaHoje();

  // null: ainda não carregou. O que falha nunca vira zero nem "nenhum ativo".
  const [ativos, setAtivos] = useState(null);
  const [config, setConfig] = useState(null);
  const [aportes, setAportes] = useState([]);
  const [falhou, setFalhou] = useState({ ativos: false, config: false });
  const [carregando, setCarregando] = useState(true);
  const [tentando, setTentando] = useState(false);
  const [quem, setQuem] = useState('');
  const [janela, setJanela] = useState(null); // { tipo: 'form' | 'aporte' | 'excluir', ativo }
  const [excluindo, setExcluindo] = useState(false);

  // Cada parte carrega por si: a que falha é avisada e mantém o último dado.
  const carregar = useCallback(() => Promise.allSettled([
    listarInvestimentos(), obterConfigInvestimento(), obterAportesPorCompetencia(mesAtual),
  ]).then(([a, c, m]) => {
    if (a.status === 'fulfilled') setAtivos(a.value?.investimentos || []);
    if (c.status === 'fulfilled') setConfig(c.value);
    if (m.status === 'fulfilled') setAportes(m.value || []);
    setFalhou({ ativos: a.status === 'rejected', config: c.status === 'rejected' });
    setCarregando(false);
    setTentando(false);
  }), [mesAtual]);
  // Aporte lançado em outra parte do app cria ativo: a tela aberta recarrega sozinha.
  useEffect(() => { carregar(); return aoLimparExtratos(carregar); }, [carregar]);
  const tentarDeNovo = () => { setTentando(true); carregar(); };

  const filtro = pessoas.some((p) => p.id === quem) ? quem : '';
  // Dado antigo, sem dono na resposta, é de quem está logado.
  const comDona = (ativos || []).map((a) => ({ ...a, usuario_id: a.usuario_id || eu?.id }));
  const visiveis = comDona.filter((a) => !filtro || a.usuario_id === filtro).sort((a, b) => totalDoAtivo(b) - totalDoAtivo(a));
  const { total, rendimento, porPessoa } = resumirCarteira(visiveis);
  const serie = aportes.map((m) => (filtro ? { ...m, aporte: m.aporte === null ? null : m.porPessoa?.[filtro] || 0 } : m));
  const doMes = aportes.find((m) => m.competencia === mesAtual);
  const meusAportes = !doMes || doMes.aporte === null ? null : doMes.porPessoa?.[eu?.id] || 0;
  const faltaMes = aportes.length === 0 || aportes.some((m) => m.falhou);
  const pessoa = pessoas.find((p) => p.id === filtro);

  const aoSalvar = (salvo) => {
    const novo = !janela.ativo;
    setAtivos((atuais) => (novo ? [...atuais, salvo] : atuais.map((a) => (a.id === salvo.id ? salvo : a))));
    avisar(janela.tipo === 'aporte' ? `Aporte em ${salvo.nome} registrado.` : novo ? `${salvo.nome} entrou na carteira.` : `${salvo.nome}: alterações salvas.`);
    setJanela(null);
  };
  const excluir = async () => {
    const { id, nome } = janela.ativo;
    setExcluindo(true);
    try {
      await removerInvestimento(id);
      setAtivos((atuais) => atuais.filter((a) => a.id !== id));
      setJanela(null);
      avisar(`${nome} excluído.`);
    } catch {
      avisar(`Não foi possível excluir ${nome}. Tente de novo.`, { tipo: 'erro' });
    } finally { setExcluindo(false); }
  };

  return (
    <Casca titulo="Investimentos">
      <Topo>
        <TituloTela>Investimentos</TituloTela>
        {ativos && <Botao $variante="principal" onClick={() => setJanela({ tipo: 'form', ativo: null })}><Plus size={18} aria-hidden="true" />Novo ativo</Botao>}
      </Topo>

      {carregando || carregandoEspaco ? <p role="status">Carregando os investimentos…</p> : (
        <>
          {(falhou.ativos || falhou.config || faltaMes) && (
            <div style={{ marginBottom: 24 }}>
              <AvisoFalha onTentar={tentarDeNovo} tentando={tentando}>
                {falhou.ativos
                  ? (ativos ? 'Não foi possível atualizar os ativos. Os valores são os últimos carregados.' : 'Não foi possível carregar os ativos.')
                  : falhou.config ? 'Não foi possível carregar a sua meta.' : 'Não foi possível carregar os aportes de todos os meses.'}
              </AvisoFalha>
            </div>
          )}

          {temEspaco && (
            <Segmento
              rotulo="De quem" valor={filtro} aoMudar={setQuem}
              opcoes={[{ valor: '', nome: 'Nós dois' }, ...pessoas.map((p) => ({ valor: p.id, nome: p.curto }))]}
            />
          )}

          {ativos && (
            <Patrimonio aria-label="Patrimônio" style={{ paddingTop: 24 }}>
              <div>
                <h2>{pessoa ? `${pessoa.curto} tem investido` : temEspaco ? 'Vocês têm investido' : 'Você tem investido'}</h2>
                <strong>{fmtCurrency(total)}</strong>
                {rendimento > 0 && <p><Valor>{fmtCurrency(rendimento)}</Valor> são rendimento.</p>}
                {APORTE_ATIVO_PAUSADO && visiveis.length > 0 && <Nota>{MOTIVO_APORTE_PAUSADO}</Nota>}
              </div>
              {temEspaco && !filtro && (
                <dl>
                  {pessoas.map((p) => (
                    <div key={p.id}><Avatar pessoa={p} decorativo /><div><dt>{p.curto}</dt><dd>{fmtCurrency(porPessoa[p.id] || 0)}</dd></div></div>
                  ))}
                </dl>
              )}
            </Patrimonio>
          )}

          <Colunas>
            {ativos && (
              <Secao aria-labelledby="carteira">
                <TituloSecao id="carteira" style={{ marginBottom: 12 }}>Ativos</TituloSecao>
                {visiveis.length > 0 ? (
                  <Lista>
                    {visiveis.map((a) => (
                      <LinhaAtivo
                        key={a.id} ativo={a} pessoa={pessoaDe(a.usuario_id)} comDona={temEspaco} total={total}
                        aoAportar={APORTE_ATIVO_PAUSADO ? undefined : () => setJanela({ tipo: 'aporte', ativo: a })}
                        aoEditar={() => setJanela({ tipo: 'form', ativo: a })} aoExcluir={() => setJanela({ tipo: 'excluir', ativo: a })}
                      />
                    ))}
                  </Lista>
                ) : <p style={{ margin: 0 }}>{pessoa && !pessoa.voce ? `${pessoa.curto} ainda não cadastrou ativos.` : 'Nenhum ativo ainda. Cadastre o que já está investido para acompanhar aqui.'}</p>}
              </Secao>
            )}
            <div>
              {config && (!filtro || filtro === eu.id) && <MetaDoMes config={config} aportado={meusAportes} aoMudar={(nova) => { setConfig(nova); avisar('Meta salva.'); }} />}
              {serie.length > 0 && <AportesPorMes serie={serie} pessoas={filtro ? [pessoa] : pessoas} />}
            </div>
          </Colunas>
        </>
      )}

      {janela?.tipo === 'form' && <FormularioAtivo ativo={janela.ativo} aoSalvar={aoSalvar} aoFechar={() => setJanela(null)} />}
      {janela?.tipo === 'aporte' && <AportarEmAtivo ativo={janela.ativo} aoSalvar={aoSalvar} aoFechar={() => setJanela(null)} />}
      {janela?.tipo === 'excluir' && (
        <Dialogo titulo={`Excluir ${janela.ativo.nome}?`} aoFechar={() => setJanela(null)} bloqueado={excluindo}>
          <p style={{ margin: 0 }}>Ele sai da lista e do total investido. Os aportes continuam nos lançamentos. Isto não mexe no dinheiro que está no banco.</p>
          <Acoes>
            <Botao onClick={() => setJanela(null)} disabled={excluindo}>Manter</Botao>
            <Botao $variante="perigo" onClick={excluir} disabled={excluindo}>{excluindo ? 'Excluindo…' : 'Excluir'}</Botao>
          </Acoes>
        </Dialogo>
      )}
    </Casca>
  );
}
