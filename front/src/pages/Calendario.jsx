// Página: Calendario (rota /calendario)
// Responsabilidade: o que vence e quando, em um calendário, com o mural de vencimentos da casa. É lembrete: nada
//   daqui entra nos gastos (CV-1). As contas ficam em utils/vencimentos.
// Depende de: services/vencimentos, services/subscriptionService, services/pluggy, EspacoContext, components/calendario

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import { CreditCard, Plus, Repeat } from 'lucide-react';
import Botao from '../components/base/Botao';
import Casca from '../components/base/Casca';
import { Item, Lista, Secao, Total } from '../components/base/Lista';
import { Nota, TituloSecao, TituloTela, Valor } from '../components/base/Texto';
import Folhinha from '../components/calendario/Folhinha';
import FormularioVencimento from '../components/calendario/FormularioVencimento';
import Recado from '../components/calendario/Recado';
import SeusAvisos from '../components/calendario/SeusAvisos';
import { diaHoje, fmtCurrency } from '../components/dashboard/dashboardUtils';
import AvisoFalha from '../components/ui/AvisoFalha';
import { useAviso } from '../contexts/AvisoContext';
import { useEspaco } from '../contexts/EspacoContext';
import { listarContas } from '../services/pluggy';
import { getSubscriptions } from '../services/subscriptionService';
import { listarVencimentos, marcarPago } from '../services/vencimentos';
import { AMPLO } from '../styles/tokens';
import { diaPorExtenso } from '../utils/lancamentos';
import { recadosDoMes, resumirMural, tambemCaem } from '../utils/vencimentos';

const Topo = styled.div`
  display: flex; align-items: flex-end; justify-content: space-between; flex-wrap: wrap; gap: var(--e4); padding: 28px 0 var(--e5);
  p { max-width: 60ch; margin-top: 6px; text-wrap: pretty; } button > span { margin-left: -4px; }
  /* No celular o botão sobe para a linha do título: o calendário e o mural cabem mais perto um do outro. */
  @media (max-width: 760px) {
    display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 0 var(--e3); padding: var(--e2) 0 var(--e4);
    > div { display: contents; } p { grid-area: 2 / 1 / auto / span 2; } button > span { display: none; }
  }
`;
const Colunas = styled.div`
  display: grid; grid-template: auto 1fr / minmax(0, 1.75fr) minmax(0, 1fr); gap: var(--e6) var(--e7); align-items: start;
  > :nth-child(2) { grid-area: 1 / 2 / span 2; }
  @media (max-width: 960px) { grid-template: none / minmax(0, 1fr); > :nth-child(2) { grid-area: auto; } }
  @media (min-width: ${AMPLO}) { grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); }
`;
const Lado = styled.div`display: grid; gap: var(--e6);`;
const Mural = styled.ul`
  display: grid; gap: 24px; margin: 24px 0 0; padding: 0; list-style: none;
  @media (min-width: ${AMPLO}) { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px 20px; }
`;
const Cabeca = styled.div`display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0 var(--e3); min-height: 44px;`;

const nomeDoMes = (mes) => new Date(Number(mes.slice(0, 4)), Number(mes.slice(5)) - 1, 1).toLocaleDateString('pt-BR', { month: 'long' });
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

export default function Calendario() {
  const { avisar } = useAviso();
  const { pessoas, pessoaDe, temEspaco } = useEspaco();
  const [busca, setBusca] = useSearchParams();
  const hoje = diaHoje();
  const pedido = busca.get('mes');
  const mes = /^20\d{2}-(0[1-9]|1[0-2])$/.test(pedido || '') ? pedido : hoje.slice(0, 7);

  const [vencimentos, setVencimentos] = useState(null); // null: ainda não carregou
  const [falhou, setFalhou] = useState(false);
  const [outros, setOutros] = useState({ assinaturas: [], contas: [], falhou: false });
  const [escolhido, setEscolhido] = useState('');
  const [janela, setJanela] = useState(null); // { vencimento, dia }
  const [ocupados, setOcupados] = useState([]);

  const carregar = useCallback(() => listarVencimentos().then(
    (lista) => { setVencimentos(lista); setFalhou(false); }, () => setFalhou(true),
  ), []);
  const carregarOutros = useCallback(async () => {
    const [assinaturas, contas] = await Promise.allSettled([getSubscriptions(), listarContas()]);
    setOutros({ assinaturas: assinaturas.value || [], contas: contas.value?.contas || [], falhou: [assinaturas, contas].some((r) => r.status === 'rejected') });
  }, []);
  useEffect(() => { carregar(); carregarOutros(); }, [carregar, carregarOutros]);

  const mudarMes = (novo) => {
    setEscolhido('');
    setBusca(novo === hoje.slice(0, 7) ? {} : { mes: novo }, { replace: true });
  };
  const guardar = (salvo) => setVencimentos((atuais) => (atuais.some((v) => v._id === salvo._id)
    ? atuais.map((v) => (v._id === salvo._id ? salvo : v)) : [...atuais, salvo]));

  const recados = useMemo(() => recadosDoMes(vencimentos, mes, hoje), [vencimentos, mes, hoje]);
  const caem = useMemo(() => tambemCaem({ ...outros, mes, hoje }), [outros, mes, hoje]);
  const porDia = useMemo(() => {
    const dias = {};
    const por = (dia, item) => { (dias[dia] ||= []).push(item); };
    recados.forEach((r) => por(r.dia, { chave: r.chave, nome: r.vencimento.titulo, pessoa: pessoaDe(r.vencimento.usuario_id), pago: Boolean(r.pago) }));
    caem.forEach((c) => por(c.dia, { chave: c.chave, nome: c.nome, pessoa: null, pago: false }));
    return dias;
  }, [recados, caem, pessoaDe]);

  const marcar = async ({ chave, dia, pago, vencimento }) => {
    setOcupados((o) => [...o, chave]);
    try {
      guardar(await marcarPago(vencimento._id, dia, !pago));
      avisar(pago ? `${vencimento.titulo} voltou para o que falta pagar.` : `${vencimento.titulo}: marcado como pago. Os avisos deste dia param.`);
    } catch (erro) {
      avisar(erro?.response?.data?.erro || `Não foi possível marcar ${vencimento.titulo}. Tente de novo.`, { tipo: 'erro' });
    } finally { setOcupados((o) => o.filter((c) => c !== chave)); }
  };
  const aoSalvar = (salvo) => {
    guardar(salvo);
    avisar(janela.vencimento ? `${salvo.titulo}: alterações salvas.` : `${salvo.titulo} está no mural.`);
    setJanela(null);
  };
  const aoExcluir = (id) => {
    avisar(`${janela.vencimento.titulo} saiu do mural.`);
    setVencimentos((atuais) => atuais.filter((v) => v._id !== id));
    setJanela(null);
  };

  const visiveis = recados.filter((r) => !escolhido || r.dia === escolhido);
  const tambem = caem.filter((c) => !escolhido || c.dia === escolhido);
  const resumo = resumirMural(recados);
  const legenda = [
    ...pessoas.map((p) => ({ nome: temEspaco ? `Mural, ${p.curto}` : 'Mural', pessoa: p })), { nome: 'Assinatura ou fatura', pessoa: null },
  ];
  const novo = (dia = '') => setJanela({ vencimento: null, dia });

  return (
    <Casca titulo="Calendário">
      <Topo>
        <div>
          <TituloTela>Calendário</TituloTela>
          <p>{temEspaco ? 'O que vence e quando. Quem pagar marca, e os dois veem.' : 'O que vence e quando, com aviso antes.'}</p>
        </div>
        {vencimentos && <Botao $variante="principal" aria-label="Novo vencimento" onClick={() => novo(escolhido)}><Plus size={18} aria-hidden="true" />Novo<span>vencimento</span></Botao>}
      </Topo>

      {falhou && <AvisoFalha onTentar={carregar}>Não foi possível carregar o mural de vencimentos.</AvisoFalha>}
      {!falhou && !vencimentos && <p role="status">Carregando o calendário…</p>}

      {vencimentos && (
        <Colunas>
          <Folhinha mes={mes} hoje={hoje} escolhido={escolhido} porDia={porDia} legenda={legenda} aoMudarMes={mudarMes} aoEscolher={setEscolhido} />
          <Lado>
            <Secao aria-labelledby="mural">
              <Cabeca>
                <TituloSecao id="mural">{escolhido ? diaPorExtenso(escolhido, hoje) : `Mural de ${nomeDoMes(mes)}`}</TituloSecao>
                {escolhido && <Botao $variante="texto" onClick={() => setEscolhido('')}>Ver o mês todo</Botao>}
              </Cabeca>
              {!escolhido && resumo.abertos > 0 && (
                <>
                  {resumo.valor > 0 && <Total style={{ marginBottom: 0 }}>{fmtCurrency(resumo.valor)}</Total>}
                  <Nota>
                    {resumo.valor > 0 ? `a pagar em ${plural(resumo.abertos, 'vencimento', 'vencimentos')}` : `${plural(resumo.abertos, 'vencimento', 'vencimentos')} a pagar`}
                    {resumo.semValor > 0 && resumo.valor > 0 && `, ${resumo.semValor} sem valor informado`}. É só lembrete: não mexe nos seus gastos.
                  </Nota>
                </>
              )}
              {visiveis.length > 0 ? (
                <Mural>
                  {visiveis.map((r) => (
                    <Recado
                      key={r.chave} recado={r} hoje={hoje} pessoa={pessoaDe(r.vencimento.usuario_id)} quemPagou={r.pago && pessoaDe(r.pago.por)}
                      ocupado={ocupados.includes(r.chave)} aoMarcar={() => marcar(r)} aoEditar={() => setJanela({ vencimento: r.vencimento })}
                    />
                  ))}
                </Mural>
              ) : (
                <>
                  <p style={{ margin: '4px 0 12px' }}>
                    {escolhido ? 'Nenhum recado neste dia.' : 'Nada no mural deste mês. Coloquem aqui o aluguel, a luz, o IPTU: o aviso chega antes de vencer.'}
                  </p>
                  <div><Botao onClick={() => novo(escolhido)}>{escolhido ? 'Adicionar neste dia' : 'Adicionar um vencimento'}</Botao></div>
                </>
              )}
            </Secao>

            {(tambem.length > 0 || outros.falhou) && (
              <Secao aria-labelledby="tambem">
                <TituloSecao id="tambem">{escolhido ? 'Também cai neste dia' : 'Também vai cair'}</TituloSecao>
                <Nota>Assinaturas e faturas que já estão no app. Estas não geram aviso.</Nota>
                {outros.falhou && <AvisoFalha onTentar={carregarOutros}>Não foi possível carregar todas as assinaturas e faturas.</AvisoFalha>}
                <Lista>
                  {tambem.map((c) => (
                    <Item key={c.chave}>
                      {c.tipo === 'fatura' ? <CreditCard size={20} strokeWidth={1.7} aria-hidden="true" /> : <Repeat size={20} strokeWidth={1.7} aria-hidden="true" />}
                      <div><strong>{c.nome}</strong><small>{diaPorExtenso(c.dia, hoje)}{temEspaco && c.usuario_id && `, ${pessoaDe(c.usuario_id)?.curto}`}</small></div>
                      <div><Valor>{fmtCurrency(c.valor)}</Valor></div>
                    </Item>
                  ))}
                </Lista>
              </Secao>
            )}
          </Lado>
          <SeusAvisos />
        </Colunas>
      )}

      {janela && (
        <FormularioVencimento vencimento={janela.vencimento} dia={janela.dia} aoSalvar={aoSalvar} aoExcluir={aoExcluir} aoFechar={() => setJanela(null)} />
      )}
    </Casca>
  );
}
