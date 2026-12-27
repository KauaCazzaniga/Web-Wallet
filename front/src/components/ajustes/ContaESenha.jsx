// Componente: ContaESenha
// Responsabilidade: com que conta a pessoa entrou e o caminho para trocar a senha.
// Depende de: AuthContext, components/base

import React, { useContext } from 'react';
import { Link } from 'react-router-dom';
import Botao from '../base/Botao';
import Painel from '../base/Painel';
import { Nota, TituloSecao } from '../base/Texto';
import { AuthContext } from '../../contexts/AuthContext';

export default function ContaESenha() {
  const { user } = useContext(AuthContext);
  return (
    <Painel aria-labelledby="conta">
      <TituloSecao id="conta">Conta e senha</TituloSecao>
      <p style={{ margin: '12px 0 16px', overflowWrap: 'anywhere' }}><strong>{user?.name}</strong><br />{user?.email}</p>
      <Botao as={Link} to="/forgot-password" state={{ email: user?.email }}>Trocar a senha</Botao>
      <Nota style={{ marginTop: 12 }}>Enviamos um código para o seu e-mail. A senha é só sua: quem divide a casa entra com a própria.</Nota>
    </Painel>
  );
}
