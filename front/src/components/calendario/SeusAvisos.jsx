// Componente: SeusAvisos
// Responsabilidade: como quem está logado é avisado: e-mail e aparelhos ligados. Cada pessoa cuida do seu (CV-5 e CV-6).
// Depende de: components/base, services/vencimentos, AvisoContext

import { useCallback, useEffect, useState } from 'react';
import styled from 'styled-components';
import { CalendarPlus, Mail, Smartphone } from 'lucide-react';
import Botao from '../base/Botao';
import Dialogo, { Acoes } from '../base/Dialogo';
import { Item, Lista } from '../base/Lista';
import Painel from '../base/Painel';
import Segmento from '../base/Segmento';
import { Nota, TituloSecao } from '../base/Texto';
import AvisoFalha from '../ui/AvisoFalha';
import LigarIphone from './LigarIphone';
import { useAviso } from '../../contexts/AvisoContext';
import { definirAvisosPorEmail, desligarAparelho, obterAvisos } from '../../services/vencimentos';
import { formatarMomento } from '../../utils/contas';

const Linhas = styled(Lista)`
  margin-top: var(--e2);
  > li { flex-wrap: wrap; > svg { flex: none; } > div:first-of-type { flex: 1 1 140px; } small { overflow-wrap: anywhere; } }
`;
const OPCOES = [{ valor: 'sim', nome: 'Ligado' }, { valor: 'nao', nome: 'Desligado' }];

export default function SeusAvisos() {
  const { avisar } = useAviso();
  const [avisos, setAvisos] = useState(null);
  const [falhou, setFalhou] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [ligando, setLigando] = useState(false);
  const [desligando, setDesligando] = useState(null);

  const carregar = useCallback(() => obterAvisos().then((dados) => { setAvisos(dados); setFalhou(false); }, () => setFalhou(true)), []);
  useEffect(() => { carregar(); }, [carregar]);

  const mudarEmail = async (escolha) => {
    setOcupado(true);
    try {
      setAvisos(await definirAvisosPorEmail(escolha === 'sim'));
      avisar(escolha === 'sim' ? 'Você vai receber os vencimentos por e-mail.' : 'Você não recebe mais e-mail de vencimento.');
    } catch {
      avisar('Não foi possível mudar o e-mail. Tente de novo.', { tipo: 'erro' });
    } finally { setOcupado(false); }
  };
  const desligar = async () => {
    setOcupado(true);
    try {
      await desligarAparelho(desligando.id);
      setAvisos((a) => ({ ...a, aparelhos: a.aparelhos.filter((l) => l.id !== desligando.id) }));
      setDesligando(null);
      avisar('Desligado. O endereço não funciona mais.');
    } catch {
      avisar('Não foi possível desligar. Tente de novo.', { tipo: 'erro' });
    } finally { setOcupado(false); }
  };

  return (
    <Painel aria-labelledby="seus-avisos">
      <TituloSecao id="seus-avisos">Os seus avisos</TituloSecao>
      <Nota>Cada um escolhe os seus. Saem de manhã, nos dias marcados em cada vencimento, e no dia seguinte se ele venceu sem ser marcado como pago.</Nota>
      {falhou && <AvisoFalha onTentar={carregar}>Não foi possível carregar os seus avisos.</AvisoFalha>}
      {avisos && (
        <Linhas>
          <Item>
            <Mail size={20} strokeWidth={1.7} aria-hidden="true" />
            <div><strong>E-mail</strong><small>{avisos.emailConfirmado ? avisos.email : 'Confirme o seu e-mail para receber.'}</small></div>
            <div><Segmento rotulo="Aviso por e-mail" opcoes={OPCOES} valor={avisos.avisosPorEmail ? 'sim' : 'nao'} aoMudar={mudarEmail} disabled={ocupado} /></div>
          </Item>
          {avisos.aparelhos.map((a, i) => (
            <Item key={a.id}>
              <Smartphone size={20} strokeWidth={1.7} aria-hidden="true" />
              <div>
                <strong>Calendário ligado{avisos.aparelhos.length > 1 ? ` (${i + 1})` : ''}</strong>
                <small>{a.ultimoAcesso ? `Buscou ${formatarMomento(a.ultimoAcesso)}` : 'Ainda não buscou os vencimentos'}{a.mostrarValor && ', com o valor'}</small>
              </div>
              <div><Botao $variante="texto" aria-label={`Desligar o calendário ${i + 1}`} onClick={() => setDesligando(a)}>Desligar</Botao></div>
            </Item>
          ))}
          <Item>
            <CalendarPlus size={20} strokeWidth={1.7} aria-hidden="true" />
            <div><strong>Calendário do iPhone</strong><small>{avisos.aparelhos.length ? 'Ligue outro aparelho.' : 'Os vencimentos aparecem lá, com alerta.'}</small></div>
            <div><Botao onClick={() => setLigando(true)}>Ligar</Botao></div>
          </Item>
        </Linhas>
      )}
      {ligando && <LigarIphone aoLigar={carregar} aoFechar={() => { setLigando(false); carregar(); }} />}
      {desligando && (
        <Dialogo titulo="Desligar este calendário?" aoFechar={() => setDesligando(null)} bloqueado={ocupado}>
          <p style={{ margin: 0 }}>O aparelho para de receber os vencimentos. Os que já estão nele podem continuar até você apagar a assinatura no app Calendário.</p>
          <Acoes>
            <Botao onClick={() => setDesligando(null)} disabled={ocupado}>Manter</Botao>
            <Botao $variante="perigo" onClick={desligar} disabled={ocupado}>{ocupado ? 'Desligando…' : 'Desligar'}</Botao>
          </Acoes>
        </Dialogo>
      )}
    </Painel>
  );
}
