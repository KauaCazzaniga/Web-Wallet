// Componente: Topo
// Responsabilidade: a marca e os dois caminhos de quem chega: Entrar e entender o convite. A página conta um dia:
//   o relógio vai da manhã à noite com a rolagem, e as duas cores se encontram na linha de baixo quando ela termina.
// Depende de: components/inicio (base, useCinema), motion/rolagem, react-router-dom

import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { animarNaRolagem } from '../../motion/rolagem';
import { Cheio, Largura, Quieto } from './base';
import { useMovimento } from './useCinema';

const Barra = styled.header`
  position: sticky; top: 0; z-index: 10; background: color-mix(in srgb, var(--fundo) 97%, transparent);
  nav { display: flex; align-items: center; gap: var(--e2); }
  @media (max-width: 760px) {
    nav > :first-child { display: none; }
    nav > :last-child { min-height: 44px; padding-inline: 20px; }
  }
`;
const Linha = styled(Largura)`
  display: flex; align-items: center; gap: var(--e3); min-height: 72px; > nav { margin-left: auto; }
  @media (max-width: 760px) { min-height: 64px; }
`;
const Marca = styled.a`
  display: inline-flex; align-items: center; min-height: 44px; font: 600 25px / 1 var(--f-titulo); color: var(--titulo); text-decoration: none;
  &::after { content: ''; width: 0.34em; height: 0.34em; margin: 0.24em 0 0 0.16em; border-radius: 50%; background: var(--mistura-fina); }
`;
const Relogio = styled.svg`
  width: 34px; height: 34px; margin-left: 4px; fill: none; stroke: var(--titulo); stroke-width: 2.4; stroke-linecap: round;
  .hora { transform: rotate(215deg); } .minuto { transform: rotate(60deg); }
`;
const Encontro = styled.i`
  position: absolute; inset: auto 0 0; height: 3px; pointer-events: none;
  &::before { content: ''; position: absolute; inset: auto 0 0; height: 1px; background: var(--linha); }
  > i { position: absolute; top: 0; bottom: 0; width: 50%; transform: scaleX(0); }
  > :first-child { left: 0; transform-origin: left; background: var(--p-azul-forte); }
  > :last-child { right: 0; transform-origin: right; background: var(--p-rosa-forte); }
`;

/** Das 7h10 às 21h40: os ponteiros dão as voltas que dariam no dia. */
const DIA = { hora: [215, 215 + 14.5 * 30], minuto: [60, 60 + 14.5 * 360] };

export default function Topo() {
  const barra = useRef(null);
  const { anima } = useMovimento();
  useEffect(() => {
    const assunto = document.getElementById('conteudo');
    if (!anima || !assunto) return undefined;
    const na = (seletor, de, ate) => [...barra.current.querySelectorAll(seletor)]
      .map((alvo) => animarNaRolagem(alvo, [{ transform: de }, { transform: ate }], { assunto, faixa: 'contain' }));
    const ligadas = [
      ...na('.hora', ...DIA.hora.map((g) => `rotate(${g}deg)`)), ...na('.minuto', ...DIA.minuto.map((g) => `rotate(${g}deg)`)),
      ...na('[data-metade]', 'scaleX(0)', 'scaleX(1)'),
    ];
    return () => ligadas.forEach((d) => d());
  }, [anima]);

  return (
    <Barra ref={barra}>
      <Linha>
        <Marca href="#conteudo" aria-label="Waltrix, início">Waltrix</Marca>
        <Relogio viewBox="-20 -20 40 40" aria-hidden="true">
          <circle r="17" fill="var(--superficie)" /><path className="hora" d="M0 0v-8" /><path className="minuto" d="M0 0v-12" stroke="var(--p-rosa-forte)" />
        </Relogio>
        <nav aria-label="Principal">
          <Quieto as="a" href="#convite" $variante="texto">Recebi um convite</Quieto>
          <Cheio as={Link} to="/login" $variante="principal">Entrar</Cheio>
        </nav>
      </Linha>
      <Encontro aria-hidden="true"><i data-metade /><i data-metade /></Encontro>
    </Barra>
  );
}
