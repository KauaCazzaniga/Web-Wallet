// Componente: Abertura
// Responsabilidade: a pergunta que todo casal faz, sobre a mesa da cozinha, e os dois caminhos.
// Depende de: components/inicio (base, Mesa), react-router-dom

import React from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { Acoes, Cheio, Largura, Quieto } from './base';
import Mesa from './Mesa';

const Secao = styled.section`position: relative; overflow: hidden; padding-top: clamp(28px, 4vw, 56px);`;
const Pergunta = styled.h1`
  position: relative; z-index: 2; font-size: clamp(48px, 8.8vw, 136px); line-height: 0.96; letter-spacing: -0.045em; text-wrap: wrap;
  @media (max-width: 600px) { font-size: 15vw; }
`;
const Resposta = styled.div`
  position: relative; z-index: 2; display: grid; gap: var(--e5); width: min(390px, 100%); padding: clamp(28px, 4vw, 52px) 0 clamp(64px, 8vw, 120px);
  p { font-size: clamp(18px, 1.6vw, 21px); }
  @media (max-width: 900px) { padding-bottom: 0; width: min(520px, 100%); }
`;

export default function Abertura() {
  return (
    <Secao aria-labelledby="abertura">
      <Largura>
        <Pergunta id="abertura">Amor, a gente<br /> já pagou<br /> a luz?</Pergunta>
        <Resposta>
          <p>Com as contas de vocês na mesma mesa, ninguém precisa lembrar de tudo. Os dois abrem o Waltrix e veem.</p>
          <Acoes>
            <Cheio as={Link} to="/login" $variante="principal">Entrar</Cheio>
            <Quieto as="a" href="#convite" $variante="texto">Recebi um convite</Quieto>
          </Acoes>
        </Resposta>
      </Largura>
      <Mesa />
    </Secao>
  );
}
