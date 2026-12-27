// Página: ForgotPassword (rota /forgot-password)
// Responsabilidade: trocar a senha com um código enviado por e-mail. Serve a quem esqueceu a senha e a
//   quem quer trocá-la com a sessão aberta (Configurações).
// Depende de: AuthContext, AvisoContext, components/entrada

import React, { useContext, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Botao from '../components/base/Botao';
import { Erro, TituloTela } from '../components/base/Texto';
import { CampoCodigo, CampoEmail, CampoSenha } from '../components/entrada/campos';
import Moldura from '../components/entrada/Moldura';
import Rodape from '../components/entrada/Rodape';
import { AuthContext } from '../contexts/AuthContext';
import { useAviso } from '../contexts/AvisoContext';
import { MIN_SENHA } from '../utils/senha';

const TROCADA = 'Senha trocada.';

export default function ForgotPassword() {
  const navegar = useNavigate();
  const { state } = useLocation();
  const { forgotPassword, resetPassword, authenticated } = useContext(AuthContext);
  const { avisar } = useAviso();
  const [email, setEmail] = useState(state?.email || '');
  const [enviado, setEnviado] = useState(false);
  const [codigo, setCodigo] = useState('');
  const [senha, setSenha] = useState('');
  const [falha, setFalha] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const executar = (tarefa) => async (e) => {
    e.preventDefault();
    setFalha('');
    setOcupado(true);
    try { await tarefa(); } catch (erro) {
      setFalha(erro?.response?.data?.error || 'Não deu certo. Confira a internet e tente de novo.');
    } finally { setOcupado(false); }
  };
  const enviar = executar(async () => { await forgotPassword(email.trim()); setEnviado(true); });
  const trocar = executar(async () => {
    await resetPassword(email.trim(), codigo, senha);
    if (authenticated) { avisar(TROCADA); navegar('/configuracoes', { replace: true }); }
    else navegar('/login', { replace: true, state: { email: email.trim(), message: `${TROCADA} Entre com a senha nova.` } });
  });

  return (
    <Moldura titulo="Trocar a senha">
      <TituloTela>Trocar a senha</TituloTela>
      {enviado ? (
        <>
          <p>Se <strong>{email}</strong> tem uma conta, o código chega em instantes. Olhe também o spam.</p>
          <form onSubmit={trocar}>
            <CampoCodigo valor={codigo} aoMudar={setCodigo} dica="Vale por 15 minutos." />
            <CampoSenha
              rotulo="Senha nova" valor={senha} aoMudar={setSenha} autoComplete="new-password" minLength={MIN_SENHA}
              dica={`Pelo menos ${MIN_SENHA} caracteres.`}
            />
            {falha && <Erro role="alert">{falha}</Erro>}
            <Botao type="submit" $variante="principal" disabled={ocupado}>{ocupado ? 'Trocando…' : 'Trocar a senha'}</Botao>
          </form>
        </>
      ) : (
        <form onSubmit={enviar}>
          <p>Vamos enviar um código de 6 dígitos para o seu e-mail.</p>
          <CampoEmail valor={email} aoMudar={setEmail} />
          {falha && <Erro role="alert">{falha}</Erro>}
          <Botao type="submit" $variante="principal" disabled={ocupado}>{ocupado ? 'Enviando…' : 'Enviar código'}</Botao>
        </form>
      )}
      <Rodape>
        {enviado && <Botao $variante="texto" onClick={() => { setEnviado(false); setCodigo(''); setFalha(''); }}>Não chegou? Pedir de novo</Botao>}
        {authenticated
          ? <Botao as={Link} to="/configuracoes" $variante="texto">Voltar para Configurações</Botao>
          : <Botao as={Link} to="/login" state={{ email: email.trim() }} $variante="texto">Voltar para Entrar</Botao>}
      </Rodape>
    </Moldura>
  );
}
