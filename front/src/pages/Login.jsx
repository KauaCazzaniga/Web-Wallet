// Página: Login (rota /login)
// Responsabilidade: entrar. Quem veio de um convite volta a ele; quem veio de uma tela, à tela pedida.
// Depende de: AuthContext, utils/convite, components/entrada

import { useContext, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import Botao from '../components/base/Botao';
import { Erro, Nota, TituloTela } from '../components/base/Texto';
import { CampoEmail, CampoSenha } from '../components/entrada/campos';
import Moldura from '../components/entrada/Moldura';
import Rodape from '../components/entrada/Rodape';
import { AuthContext } from '../contexts/AuthContext';
import { destinoAposEntrar, receberConvite } from '../utils/convite';

export default function Login() {
  const { state } = useLocation();
  const { login, authenticated, sessaoVencida } = useContext(AuthContext);
  const [email, setEmail] = useState(state?.email || '');
  const [senha, setSenha] = useState('');
  const [falha, setFalha] = useState(null); // { error, needsVerification }
  const [entrando, setEntrando] = useState(false);
  const temConvite = Boolean(receberConvite(''));

  const entrar = async (e) => {
    e.preventDefault();
    setFalha(null);
    setEntrando(true);
    const resultado = await login(email, senha);
    // Com sucesso, `authenticated` muda e o Navigate abaixo leva ao destino.
    if (!resultado.success) setFalha(resultado);
    setEntrando(false);
  };

  if (authenticated) return <Navigate to={destinoAposEntrar(state)} replace />;

  return (
    <Moldura titulo="Entrar">
      <TituloTela>Entrar</TituloTela>
      {state?.message && <p role="status">{state.message}</p>}
      {sessaoVencida && !state?.message && <p role="status">Sua entrada neste aparelho terminou. Entre de novo para continuar.</p>}
      {temConvite && !state?.message && <p>Entre com o e-mail em que você recebeu o convite.</p>}
      <form onSubmit={entrar}>
        <CampoEmail valor={email} aoMudar={setEmail} />
        <CampoSenha valor={senha} aoMudar={setSenha} autoComplete="current-password" />
        {falha && <Erro role="alert">{falha.error}</Erro>}
        {falha?.needsVerification && <Botao as={Link} to="/verify-email" state={{ email: email.trim() }}>Confirmar o e-mail</Botao>}
        <Botao type="submit" $variante="principal" disabled={entrando}>{entrando ? 'Entrando…' : 'Entrar'}</Botao>
      </form>
      <Rodape>
        <Botao as={Link} to="/forgot-password" state={{ email: email.trim() }} $variante="texto">Esqueci a senha</Botao>
        {temConvite
          ? <Botao as={Link} to="/register" $variante="texto">Criar conta com o convite</Botao>
          : <Nota>Para criar uma conta, peça um convite a quem já usa o Waltrix.</Nota>}
      </Rodape>
    </Moldura>
  );
}
