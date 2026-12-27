// Componente: Chamada
// Responsabilidade: o fim da página: Entrar e o que fazer com o convite (`#convite`). O cadastro é fechado
//   (EC-12): quem não tem convite é orientado a pedir um, sem link para criar conta.
// Depende de: components/inicio/base, react-router-dom

import React from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { Cheio, Largura } from './base';

const Secao = styled.section`
  padding-bottom: var(--secao);
  h2 { font-size: clamp(46px, 9vw, 132px); letter-spacing: -0.045em; line-height: 0.96; }
`;
const Linha = styled.div`
  display: grid; grid-template-columns: auto minmax(0, 1fr); gap: clamp(24px, 5vw, 72px); align-items: center; margin-top: clamp(28px, 4vw, 52px);
  p { max-width: 52ch; }
  @media (max-width: 600px) { grid-template-columns: 1fr; justify-items: start; }
`;

export default function Chamada() {
  return (
    <Secao id="convite" aria-labelledby="chamada">
      <Largura>
        <h2 id="chamada">Hoje, depois do jantar.</h2>
        <Linha>
          <Cheio as={Link} to="/login" $variante="principal">Entrar</Cheio>
          <p>
            <strong>Recebeu um convite?</strong> Abra o link que chegou para você. Ele mostra quem convidou e leva ao cadastro.
            {' '}Ainda não tem? Peça a quem já usa o Waltrix.
          </p>
        </Linha>
      </Largura>
    </Secao>
  );
}
