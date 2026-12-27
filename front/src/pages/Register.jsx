// Página: Register (rota /register)
// Responsabilidade: criar a conta de quem foi convidado (EC-12). Sem convite nesta aba, explica como
//   conseguir um. O convite não é gasto aqui: continua guardado até o aceite.
// Depende de: AuthContext, utils/convite, components/entrada

import React, { useContext, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import Botao from '../components/base/Botao';
import Campo from '../components/base/Campo';
import { Erro, TituloTela } from '../components/base/Texto';
import { CampoEmail, CampoSenha } from '../components/entrada/campos';
import Moldura from '../components/entrada/Moldura';
import Rodape from '../components/entrada/Rodape';
import { AuthContext } from '../contexts/AuthContext';
import { receberConvite } from '../utils/convite';
import { MIN_SENHA } from '../utils/senha';

export default function Register() {
  const navegar = useNavigate();
  const { register, authenticated } = useContext(AuthContext);
  const [convite] = useState(() => receberConvite(''));
  const [dados, setDados] = useState({ nome: '', email: '', senha: '' });
  const [falha, setFalha] = useState('');
  const [criando, setCriando] = useState(false);
  const mudar = (campo) => (valor) => setDados((d) => ({ ...d, [campo]: valor }));

  const criar = async (e) => {
    e.preventDefault();
    setFalha('');
    setCriando(true);
    const email = dados.email.trim();
    const resultado = await register(dados.nome.trim(), email, dados.senha, convite);
    if (resultado.success) navegar('/verify-email', { state: { email, codeSent: true } });
    else { setFalha(resultado.error); setCriando(false); }
  };

  if (authenticated) return <Navigate to={convite ? '/convite' : '/mes'} replace />;

  if (!convite) {
    return (
      <Moldura titulo="Criar conta">
        <TituloTela>A conta é por convite</TituloTela>
        <p>Peça para quem já usa o Waltrix abrir Nossa casa e criar um convite para o seu e-mail. Depois abra o link que a pessoa enviar.</p>
        <p>Já abriu o link? Abra de novo nesta mesma aba do navegador.</p>
        <Botao as={Link} to="/login" $variante="principal">Já tenho conta</Botao>
      </Moldura>
    );
  }

  return (
    <Moldura titulo="Criar conta">
      <TituloTela>Criar conta</TituloTela>
      <p>Use o e-mail em que você recebeu o convite. Vamos enviar um código para confirmar que ele é seu.</p>
      <form onSubmit={criar}>
        <Campo rotulo="Nome">
          <input autoComplete="name" maxLength={80} required value={dados.nome} onChange={(e) => mudar('nome')(e.target.value)} />
        </Campo>
        <CampoEmail valor={dados.email} aoMudar={mudar('email')} />
        <CampoSenha valor={dados.senha} aoMudar={mudar('senha')} autoComplete="new-password" minLength={MIN_SENHA} dica={`Pelo menos ${MIN_SENHA} caracteres.`} />
        {falha && <Erro role="alert">{falha}</Erro>}
        <Botao type="submit" $variante="principal" disabled={criando}>{criando ? 'Criando…' : 'Criar conta'}</Botao>
      </form>
      <Rodape><Botao as={Link} to="/login" $variante="texto">Já tenho conta</Botao></Rodape>
    </Moldura>
  );
}
