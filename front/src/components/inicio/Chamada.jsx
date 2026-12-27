// Componente: Chamada
// Responsabilidade: o fim da página: Entrar e o que fazer com o convite (`#convite`). O cadastro é fechado
//   (EC-12): quem não tem convite é orientado a pedir um, sem link para criar conta.
//   É noite: a lua sobe na janela e as duas canecas se encostam.
// Depende de: components/inicio (base, cenas), react-router-dom

import React from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { Cheio, Largura } from './base';
import { JanelaANoite } from './cenas';

const Secao = styled.section`
  background: var(--areia); padding-block: var(--secao);
  h2 { font-size: clamp(46px, 7.4vw, 108px); letter-spacing: -0.045em; line-height: 0.96; }
`;
const Colunas = styled(Largura)`
  display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 340px); gap: clamp(32px, 5vw, 72px); align-items: center;
  @media (max-width: 900px) { grid-template-columns: minmax(0, 1fr); > :last-child { order: -1; width: min(250px, 66vw); margin-inline: auto; } }
`;
const Linha = styled.div`
  display: grid; grid-template-columns: auto minmax(0, 1fr); gap: clamp(24px, 5vw, 72px); align-items: center; margin-top: clamp(28px, 4vw, 52px);
  p { max-width: 52ch; }
  @media (max-width: 600px) { grid-template-columns: 1fr; justify-items: start; }
`;

export default function Chamada() {
  return (
    <Secao aria-labelledby="chamada">
      <Colunas>
        <div id="convite">
        <h2 id="chamada">Hoje, depois do jantar.</h2>
        <Linha>
          <Cheio as={Link} to="/login" $variante="principal">Entrar</Cheio>
          <p>
            <strong>Recebeu um convite?</strong> Abra o link que chegou para você. Ele mostra quem convidou e leva ao cadastro.
            {' '}Ainda não tem? Peça a quem já usa o Waltrix.
          </p>
        </Linha>
        </div>
        <div data-cena="entry" data-mexe><JanelaANoite /></div>
      </Colunas>
    </Secao>
  );
}
