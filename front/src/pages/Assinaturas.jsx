// Página: Assinaturas (rota /assinaturas)
// Responsabilidade: quanto as assinaturas custam, de quem são e quando caem. As contas ficam em
//   utils/assinaturas.
// Depende de: services/subscriptionService, EspacoContext, components/assinaturas

import React, { useCallback, useEffect, useState } from 'react';
import styled from 'styled-components';
import { Plus } from 'lucide-react';
import Avatar from '../components/base/Avatar';
import Botao from '../components/base/Botao';
import Casca from '../components/base/Casca';
import Dialogo, { Acoes } from '../components/base/Dialogo';
import { Item, Lista, Secao, Total } from '../components/base/Lista';
import Segmento from '../components/base/Segmento';
import { Nota, TituloSecao, TituloTela, Valor } from '../components/base/Texto';
import AvisoFalha from '../components/ui/AvisoFalha';
import FormularioAssinatura from '../components/assinaturas/FormularioAssinatura';
import LinhaAssinatura from '../components/assinaturas/LinhaAssinatura';
import { diaHoje, fmtCurrency } from '../components/dashboard/dashboardUtils';
import { useAviso } from '../contexts/AvisoContext';
import { useEspaco } from '../contexts/EspacoContext';
import { deleteSubscription, getSubscriptions, updateSubscription } from '../services/subscriptionService';
import { AMPLO } from '../styles/tokens';
import { estaAtiva, resumirAssinaturas } from '../utils/assinaturas';

const Topo = styled.div`
  display: flex; align-items: flex-end; justify-content: space-between; flex-wrap: wrap; gap: var(--e4); padding: 28px 0 var(--e5);
  p { max-width: 60ch; margin-top: 6px; }
`;
const Colunas = styled.div`
  display: grid; grid-template-columns: minmax(0, 1.9fr) minmax(0, 1fr); gap: var(--e8); align-items: start;
  > :first-child { grid-column: 2; }
  > :last-child { grid-column: 1; grid-row: 1; display: grid; gap: var(--e6); }
  @media (min-width: ${AMPLO}) { grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); }
  @media (max-width: 900px) {
    grid-template-columns: minmax(0, 1fr); gap: var(--e6);
    > :first-child, > :last-child { grid-column: 1; grid-row: auto; }
  }
`;
const porData = (a, b) => String(a.next_charge_date).localeCompare(String(b.next_charge_date));

export default function Assinaturas() {
  const { avisar } = useAviso();
  const { pessoas, eu, temEspaco, pessoaDe } = useEspaco();
  const [assinaturas, setAssinaturas] = useState(null); // null: ainda não carregou
  const [falhou, setFalhou] = useState(false);
  const [quem, setQuem] = useState('');
  const [janela, setJanela] = useState(null); // { tipo: 'form' | 'excluir', assinatura }
  const [ocupada, setOcupada] = useState('');

  const carregar = useCallback(() => getSubscriptions().then(
    (lista) => { setAssinaturas(Array.isArray(lista) ? lista : []); setFalhou(false); },
    () => setFalhou(true),
  ), []);
  useEffect(() => { carregar(); }, [carregar]);

  const guardar = (salva) => setAssinaturas((atuais) => (atuais.some((a) => a._id === salva._id)
    ? atuais.map((a) => (a._id === salva._id ? salva : a)) : [...atuais, salva]));

  const aoSalvar = (salva) => {
    guardar(salva);
    avisar(janela.assinatura ? `${salva.nome}: alterações salvas.` : `${salva.nome} entrou nas assinaturas.`);
    setJanela(null);
  };
  const alternar = async (assinatura) => {
    const pausar = estaAtiva(assinatura);
    setOcupada(assinatura._id);
    try {
      guardar(await updateSubscription(assinatura._id, { status: pausar ? 'pausado' : 'ativo' }));
      avisar(pausar ? `${assinatura.nome} pausada. Ela sai do total e do que ainda vai cair.` : `${assinatura.nome} voltou para o total.`);
    } catch {
      avisar(`Não foi possível ${pausar ? 'pausar' : 'retomar'} ${assinatura.nome}. Tente de novo.`, { tipo: 'erro' });
    } finally { setOcupada(''); }
  };
  const excluir = async () => {
    const { _id, nome } = janela.assinatura;
    setOcupada(_id);
    try {
      await deleteSubscription(_id);
      setAssinaturas((atuais) => atuais.filter((a) => a._id !== _id));
      setJanela(null);
      avisar(`${nome} excluída.`);
    } catch {
      avisar(`Não foi possível excluir ${nome}. Tente de novo.`, { tipo: 'erro' });
    } finally { setOcupada(''); }
  };

  // Dado antigo, sem dono na resposta, é de quem está logado.
  const donaDe = (a) => (a.usuario_id ? pessoaDe(a.usuario_id) : eu);
  const filtro = pessoas.some((p) => p.id === quem) ? quem : '';
  const comDona = (assinaturas || []).map((a) => ({ ...a, usuario_id: donaDe(a).id }));
  const visiveis = comDona.filter((a) => !filtro || a.usuario_id === filtro).sort(porData);
  const resumo = resumirAssinaturas(visiveis);
  const grupos = [
    { nome: 'Ativas', itens: visiveis.filter(estaAtiva) },
    { nome: 'Paradas', nota: 'Não entram no total nem no que ainda vai cair.', itens: visiveis.filter((a) => !estaAtiva(a)) },
  ].filter((g) => g.itens.length);
  const hoje = diaHoje();

  return (
    <Casca titulo="Assinaturas">
      <Topo>
        <div>
          <TituloTela>Assinaturas</TituloTela>
          <p>O que se repete todo mês ou todo ano. As que ainda não caíram já saem do valor que dá para gastar.</p>
        </div>
        {assinaturas && <Botao $variante="principal" onClick={() => setJanela({ tipo: 'form', assinatura: null })}><Plus size={18} aria-hidden="true" />Nova assinatura</Botao>}
      </Topo>

      {falhou && <AvisoFalha onTentar={carregar}>Não foi possível carregar as assinaturas.</AvisoFalha>}
      {!falhou && !assinaturas && <p role="status">Carregando as assinaturas…</p>}

      {assinaturas && (
        <>
          {temEspaco && assinaturas.length > 0 && (
            <div style={{ marginBottom: 32 }}>
              <Segmento
                rotulo="De quem" valor={filtro} aoMudar={setQuem}
                opcoes={[{ valor: '', nome: 'Nós dois' }, ...pessoas.map((p) => ({ valor: p.id, nome: p.curto }))]}
              />
            </div>
          )}
          {visiveis.length === 0 ? (
            <p>{filtro ? `${pessoaDe(filtro).curto} não tem assinaturas aqui.` : 'Nenhuma assinatura ainda. Cadastre a primeira para ela ser descontada do que dá para gastar antes de cair.'}</p>
          ) : (
            <Colunas>
              <Secao aria-label="Quanto custam">
                <TituloSecao>Por mês</TituloSecao>
                <Total style={{ marginBottom: 0 }}>{fmtCurrency(resumo.porMes)}</Total>
                <Nota>São {fmtCurrency(resumo.porAno)} por ano.</Nota>
                {temEspaco && !filtro && (
                  <Lista>
                    {pessoas.map((p) => (
                      <Item key={p.id}>
                        <Avatar pessoa={p} decorativo />
                        <div><strong>{p.curto}</strong></div>
                        <div><Valor>{fmtCurrency(resumo.porPessoa[p.id] || 0)}</Valor></div>
                      </Item>
                    ))}
                  </Lista>
                )}
              </Secao>
              <div>
                {grupos.map(({ nome, nota, itens }) => (
                  <Secao key={nome} aria-label={nome}>
                    <TituloSecao>{nome}</TituloSecao>
                    {nota && <Nota>{nota}</Nota>}
                    <Lista style={{ marginTop: 12 }}>
                      {itens.map((a) => (
                        <LinhaAssinatura
                          key={a._id} assinatura={a} pessoa={pessoaDe(a.usuario_id)} comDona={temEspaco} hoje={hoje} ocupada={ocupada === a._id}
                          aoEditar={() => setJanela({ tipo: 'form', assinatura: a })} aoAlternar={() => alternar(a)}
                          aoExcluir={() => setJanela({ tipo: 'excluir', assinatura: a })}
                        />
                      ))}
                    </Lista>
                  </Secao>
                ))}
              </div>
            </Colunas>
          )}
        </>
      )}

      {janela?.tipo === 'form' && <FormularioAssinatura assinatura={janela.assinatura} aoSalvar={aoSalvar} aoFechar={() => setJanela(null)} />}
      {janela?.tipo === 'excluir' && (
        <Dialogo titulo={`Excluir ${janela.assinatura.nome}?`} aoFechar={() => setJanela(null)} bloqueado={Boolean(ocupada)}>
          <p style={{ margin: 0 }}>Ela sai da lista e do total. As cobranças que já caíram continuam nos lançamentos. Isto não cancela o serviço com a empresa.</p>
          <Acoes>
            <Botao onClick={() => setJanela(null)} disabled={Boolean(ocupada)}>Manter</Botao>
            <Botao $variante="perigo" onClick={excluir} disabled={Boolean(ocupada)}>{ocupada ? 'Excluindo…' : 'Excluir'}</Botao>
          </Acoes>
        </Dialogo>
      )}
    </Casca>
  );
}
