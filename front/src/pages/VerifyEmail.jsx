// Página: VerifyEmail (rota /verify-email)
// Responsabilidade: confirmar o e-mail com o código de 6 dígitos. Vindo do cadastro, o código já foi
//   enviado; vindo do login, a pessoa pede o envio primeiro.
// Depende de: AuthContext, components/entrada

import React, { useContext, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Botao from '../components/base/Botao';
import { Erro, TituloTela } from '../components/base/Texto';
import { CampoCodigo, CampoEmail } from '../components/entrada/campos';
import Moldura from '../components/entrada/Moldura';
import Rodape from '../components/entrada/Rodape';
import { AuthContext } from '../contexts/AuthContext';

const mensagemDe = (erro, padrao) => erro?.response?.data?.error || padrao;

export default function VerifyEmail() {
  const navegar = useNavigate();
  const { state } = useLocation();
  const { verifyEmail, resendVerification } = useContext(AuthContext);
  const [email, setEmail] = useState(state?.email || '');
  const [codigo, setCodigo] = useState('');
  const [enviado, setEnviado] = useState(state?.codeSent === true);
  const [recado, setRecado] = useState('');
  const [falha, setFalha] = useState('');
  const [ocupado, setOcupado] = useState('');

  const executar = async (acao, tarefa, padrao) => {
    setFalha('');
    setRecado('');
    setOcupado(acao);
    try { await tarefa(); } catch (erro) { setFalha(mensagemDe(erro, padrao)); } finally { setOcupado(''); }
  };
  const enviar = () => executar('enviar', async () => {
    await resendVerification(email.trim());
    setRecado(enviado ? 'Pedimos um código novo. O anterior deixou de valer.' : '');
    setEnviado(true);
  }, 'Não foi possível enviar o código. Confira a internet e tente de novo.');
  const confirmar = () => executar('confirmar', async () => {
    await verifyEmail(email.trim(), codigo);
    navegar('/login', { replace: true, state: { email: email.trim(), message: 'E-mail confirmado. Agora é só entrar.' } });
  }, 'Não foi possível conferir o código. Confira a internet e tente de novo.');
  const aoEnviarFormulario = (acao) => (e) => { e.preventDefault(); acao(); };

  return (
    <Moldura titulo="Confirmar o e-mail">
      <TituloTela>Confirmar o e-mail</TituloTela>
      {enviado ? (
        <>
          <p>Se a conta de <strong>{email}</strong> ainda não foi confirmada, o código chega em instantes. Olhe também o spam.</p>
          <form onSubmit={aoEnviarFormulario(confirmar)}>
            <CampoCodigo valor={codigo} aoMudar={setCodigo} dica="Vale por 24 horas." />
            {recado && <p role="status">{recado}</p>}
            {falha && <Erro role="alert">{falha}</Erro>}
            <Botao type="submit" $variante="principal" disabled={Boolean(ocupado)}>{ocupado === 'confirmar' ? 'Conferindo…' : 'Confirmar'}</Botao>
          </form>
        </>
      ) : (
        <form onSubmit={aoEnviarFormulario(enviar)}>
          <p>Vamos enviar um código de 6 dígitos para o seu e-mail.</p>
          <CampoEmail valor={email} aoMudar={setEmail} />
          {falha && <Erro role="alert">{falha}</Erro>}
          <Botao type="submit" $variante="principal" disabled={Boolean(ocupado)}>{ocupado ? 'Enviando…' : 'Enviar código'}</Botao>
        </form>
      )}
      <Rodape>
        {enviado && <Botao $variante="texto" onClick={enviar} disabled={Boolean(ocupado)}>{ocupado === 'enviar' ? 'Enviando…' : 'Não chegou? Enviar outro código'}</Botao>}
        <Botao as={Link} to="/login" state={{ email: email.trim() }} $variante="texto">Já tem conta confirmada? Entrar</Botao>
      </Rodape>
    </Moldura>
  );
}
