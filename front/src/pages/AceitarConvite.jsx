// Página: AceitarConvite (rota /convite, aberta pelo link)
// Responsabilidade: mostrar quem convidou antes de qualquer confirmação e formar a casa. O token sai do
//   endereço assim que é lido (utils/convite).
// Depende de: AuthContext, EspacoContext, services/espaco, utils/convite

import React, { useCallback, useContext, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import Botao from '../components/base/Botao';
import Painel from '../components/base/Painel';
import { Erro, Nota, TituloTela } from '../components/base/Texto';
import AvisoFalha from '../components/ui/AvisoFalha';
import CarregandoPagina from '../components/CarregandoPagina';
import { AuthContext } from '../contexts/AuthContext';
import { useAviso } from '../contexts/AvisoContext';
import { useEspaco } from '../contexts/EspacoContext';
import { aceitarConvite, consultarConvite } from '../services/espaco';
import { esquecerConvite, receberConvite } from '../utils/convite';
import { diaPorExtenso } from '../utils/lancamentos';
import { dataCivil } from '../utils/transaction';
import { diaHoje } from '../components/dashboard/dashboardUtils';

const Fundo = styled.div`
  display: grid; align-content: center; justify-items: center; gap: var(--e5); min-height: 100vh; padding: var(--e5) 18px;
  background: var(--fundo); color: var(--texto); font: 400 var(--t-corpo) / 1.5 var(--f-texto);
`;
const Marca = styled.span`font: 600 23px var(--f-titulo); color: var(--titulo);`;
const Conteudo = styled(Painel).attrs({ as: 'main' })`
  display: grid; gap: var(--e4); width: min(520px, 100%); p { margin: 0; overflow-wrap: anywhere; }
  div { display: flex; flex-wrap: wrap; gap: var(--e3); }
`;

/** O convite não serve mais: não adianta guardar o token. */
const ENCERRADO = [400, 404, 410];

export default function AceitarConvite() {
  const { hash } = useLocation();
  const navegar = useNavigate();
  const { user, authenticated, loading, logout } = useContext(AuthContext);
  const { receber } = useEspaco();
  const { avisar } = useAviso();
  const [token] = useState(() => receberConvite(hash));
  const [convite, setConvite] = useState(null);
  const [falha, setFalha] = useState(null); // { status, mensagem }
  const [aceitando, setAceitando] = useState(false);

  useEffect(() => { document.title = 'Convite · Waltrix'; }, []);
  useEffect(() => { if (hash) navegar('/convite', { replace: true }); }, [hash, navegar]);

  const registrarFalha = useCallback((erro) => {
    const status = erro?.response?.status || 0;
    if (ENCERRADO.includes(status)) esquecerConvite();
    setFalha({ status, mensagem: erro?.response?.data?.erro || 'Não foi possível abrir o convite. Confira a internet.' });
  }, []);
  const consultar = useCallback(() => consultarConvite(token).then(
    (dados) => { setConvite(dados); setFalha(null); }, registrarFalha,
  ), [token, registrarFalha]);
  useEffect(() => { if (token && authenticated) consultar(); }, [token, authenticated, consultar]);

  const aceitar = async () => {
    setAceitando(true);
    try {
      receber(await aceitarConvite(token));
      esquecerConvite();
      avisar(`Pronto! Agora a casa é de vocês dois: você e ${convite.convidadoPor.nome}.`);
      navegar('/casa', { replace: true });
    } catch (erro) {
      registrarFalha(erro);
      setConvite(null);
      setAceitando(false);
    }
  };
  const recusar = () => { esquecerConvite(); navegar(authenticated ? '/mes' : '/', { replace: true }); };

  if (loading) return <CarregandoPagina />;

  const conteudo = () => {
    if (!token) {
      return (
        <>
          <TituloTela>Este link não funciona</TituloTela>
          <p>Ele pode ter sido copiado pela metade. Peça para a pessoa enviar o link inteiro ou criar outro convite.</p>
          <div><Botao as={Link} to={authenticated ? '/mes' : '/'} $variante="principal">Ir para o Waltrix</Botao></div>
        </>
      );
    }
    if (!authenticated) {
      return (
        <>
          <TituloTela>Você recebeu um convite</TituloTela>
          <p>Entre com o e-mail em que recebeu o convite para ver quem convidou. Nada é compartilhado antes de você confirmar.</p>
          <div>
            <Botao as={Link} to="/login" $variante="principal">Entrar</Botao>
            <Botao as={Link} to="/register">Criar conta</Botao>
          </div>
        </>
      );
    }
    if (falha?.status === 403) {
      return (
        <>
          <TituloTela>Confira a conta</TituloTela>
          <p>{falha.mensagem}</p>
          <p>Você entrou como {user?.email}.</p>
          <div><Botao $variante="principal" onClick={() => { logout(); navegar('/login', { replace: true }); }}>Entrar com outra conta</Botao><Botao onClick={recusar}>Agora não</Botao></div>
        </>
      );
    }
    if (falha && (ENCERRADO.includes(falha.status) || falha.status === 409)) {
      return (
        <>
          <TituloTela>Não deu para usar este convite</TituloTela>
          <Erro role="alert">{falha.mensagem}</Erro>
          <div><Botao $variante="principal" onClick={recusar}>Ir para o Waltrix</Botao></div>
        </>
      );
    }
    if (falha) return <><TituloTela>Convite</TituloTela><AvisoFalha onTentar={consultar}>{falha.mensagem}</AvisoFalha></>;
    if (!convite) return <><TituloTela>Convite</TituloTela><p role="status">Vendo quem convidou…</p></>;

    const { nome, email } = convite.convidadoPor;
    return (
      <>
        <TituloTela>{nome} convidou você para a mesma casa</TituloTela>
        <p>O convite veio de <strong>{email}</strong>. Só aceite se conhecer a pessoa.</p>
        <p>Ao aceitar, vocês passam a ver as contas, os cartões e os lançamentos um do outro. Cada um continua com a própria senha.</p>
        <Nota>Vale até {diaPorExtenso(dataCivil(convite.expiraEm), diaHoje())}.</Nota>
        <div>
          <Botao $variante="principal" onClick={aceitar} disabled={aceitando}>{aceitando ? 'Formando a casa…' : 'Aceitar e formar a casa'}</Botao>
          <Botao onClick={recusar} disabled={aceitando}>Agora não</Botao>
        </div>
      </>
    );
  };

  return <Fundo><Marca>Waltrix</Marca><Conteudo>{conteudo()}</Conteudo></Fundo>;
}
