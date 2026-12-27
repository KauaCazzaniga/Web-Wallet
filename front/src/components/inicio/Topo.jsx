// Componente: Topo
// Responsabilidade: a marca e os dois caminhos de quem chega: Entrar e entender o convite.
// Depende de: components/inicio/base, react-router-dom

import React from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { Cheio, Largura, Quieto } from './base';

const Barra = styled.header`
  position: sticky; top: 0; z-index: 10; background: color-mix(in srgb, var(--fundo) 90%, transparent); backdrop-filter: blur(10px);
  nav { display: flex; align-items: center; gap: var(--e2); }
  @media (max-width: 760px) {
    nav > :first-child { display: none; }
    nav > :last-child { min-height: 44px; padding-inline: 20px; }
  }
`;
const Linha = styled(Largura)`
  display: flex; align-items: center; justify-content: space-between; gap: var(--e3); min-height: 72px;
  @media (max-width: 760px) { min-height: 64px; }
`;
const Marca = styled.a`
  display: inline-flex; align-items: center; min-height: 44px; font: 600 25px / 1 var(--f-titulo); color: var(--titulo); text-decoration: none;
  &::after { content: ''; width: 0.34em; height: 0.34em; margin: 0.24em 0 0 0.16em; border-radius: 50%; background: var(--mistura-fina); }
`;

export default function Topo() {
  return (
    <Barra>
      <Linha>
        <Marca href="#conteudo" aria-label="Waltrix, início">Waltrix</Marca>
        <nav aria-label="Principal">
          <Quieto as="a" href="#convite" $variante="texto">Recebi um convite</Quieto>
          <Cheio as={Link} to="/login" $variante="principal">Entrar</Cheio>
        </nav>
      </Linha>
    </Barra>
  );
}
