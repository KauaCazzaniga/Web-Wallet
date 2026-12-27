// Componente: Mesa
// Responsabilidade: a ilustração da abertura. A mesa da cozinha vista de cima: os pires das duas xícaras são os
//   dois círculos do sistema, que se encontram, e a conta de luz já está paga.
// Depende de: motion/tokens, tokens (variáveis CSS), components/inicio/exemplo

import React from 'react';
import styled, { keyframes } from 'styled-components';
import { EASE_CSS } from '../../motion/tokens';
import { fmtCurrency } from '../dashboard/dashboardUtils';
import { BETO, LUZ } from './exemplo';

const daEsquerda = keyframes`from { transform: translate(-60px, -26px); opacity: 0; }`;
const daDireita = keyframes`from { transform: translate(60px, 26px); opacity: 0; }`;
const surgir = keyframes`from { opacity: 0; }`;

const Desenho = styled.svg`
  position: absolute; z-index: 1; display: block; width: clamp(560px, 64vw, 980px); right: max(-190px, -9.5vw); bottom: -17%;
  .xicara-a { animation: ${daEsquerda} 0.8s ${EASE_CSS.out} both; }
  .xicara-b { animation: ${daDireita} 0.8s 0.08s ${EASE_CSS.out} both; }
  .resto { animation: ${surgir} 0.5s 0.55s both; }
  @media (max-width: 900px) { position: relative; right: auto; bottom: auto; width: 128%; margin: -20px -6% -24% -8%; }
  @media (max-width: 600px) { width: 142%; margin: -24px -20% -30% -24%; }
  @media (prefers-reduced-motion: reduce) { .xicara-a, .xicara-b, .resto { animation: none; } }
`;

export default function Mesa() {
  return (
    <Desenho viewBox="0 0 980 980" aria-hidden="true">
      <defs>
        <linearGradient id="mesa-encontro">
          <stop offset=".08" stopColor="var(--p-azul-fundo)"/>
          <stop offset=".5" stopColor="var(--superficie)"/>
          <stop offset=".92" stopColor="var(--p-rosa-fundo)"/>
        </linearGradient>
        <clipPath id="mesa-tampo">
          <circle cx="490" cy="490" r="480"/>
        </clipPath>
        <filter id="mesa-sombra" x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="10" stdDeviation="12" floodColor="var(--sombra-da-mesa)" floodOpacity=".17"/>
        </filter>
      </defs>
      <circle cx="490" cy="490" r="480" fill="var(--areia)"/>
      <g clipPath="url(#mesa-tampo)" fill="none" stroke="var(--linha)" strokeWidth="2">
        <path d="M-10 214c260 28 420-34 1010 12M-10 372c330-26 560 40 1010-8M-10 566c300 34 620-30 1010 10M-10 742c360-24 540 34 1010-4M-10 868c300 14 620-22 1010 6"/>
        <circle cx="490" cy="490" r="462"/>
      </g>
      <g className="resto">
        <g filter="url(#mesa-sombra)" transform="rotate(9 720 330)">
          <path d="M604 172h226v300l-19-11-19 11-19-11-19 11-18-11-19 11-19-11-19 11-19-11-19 11-27-11Z" fill="var(--superficie)"/>
          <text x="630" y="222" fontFamily="var(--f-titulo)" fontSize="27" fontWeight="500" fill="var(--titulo)">Conta de luz</text>
          <path d="M630 246h174" stroke="var(--linha)" strokeWidth="2"/>
          <text x="630" y="288" fontFamily="var(--f-titulo)" fontSize="30" fontWeight="500" fill="var(--titulo)">{fmtCurrency(LUZ)}</text>
          <g transform="translate(630 316)">
            <rect width="150" height="42" rx="21" fill="var(--p-rosa-fundo)"/>
            <circle cx="21" cy="21" r="14" fill="var(--p-rosa-vivo)"/>
            <path d="m15 21 4.5 4.5 8-9" fill="none" stroke="var(--titulo)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"/>
            <text x="44" y="27" fontFamily="var(--f-texto)" fontSize="17" fontWeight="700" fill="var(--p-rosa-texto)">{BETO.curto} pagou</text>
          </g>
          <path d="M630 390h120M630 412h84" stroke="var(--trilho)" strokeWidth="7" strokeLinecap="round"/>
        </g>
      </g>
      <g className="xicara-a">
        <circle cx="352" cy="520" r="158" fill="var(--p-azul-vivo)" filter="url(#mesa-sombra)"/>
        <circle cx="352" cy="520" r="138" fill="none" stroke="var(--p-azul2-vivo)" strokeWidth="2"/>
      </g>
      <g className="xicara-b">
        <circle cx="560" cy="604" r="158" fill="var(--p-rosa-vivo)" filter="url(#mesa-sombra)"/>
        <circle cx="560" cy="604" r="138" fill="none" stroke="var(--p-rosa2-vivo)" strokeWidth="2"/>
      </g>
      <path className="resto" d="M497.7 458.8A158 158 0 0 1 414.3 665.2A158 158 0 0 1 497.7 458.8Z" fill="url(#mesa-encontro)"/>
      <g className="xicara-a">
        <path d="M262 470 206 438" stroke="var(--superficie)" strokeWidth="30" strokeLinecap="round"/>
        <circle cx="318" cy="506" r="82" fill="var(--superficie)" filter="url(#mesa-sombra)"/>
        <circle cx="318" cy="506" r="66" fill="var(--cafe)"/>
        <path d="M276 482a50 50 0 0 1 44-26" fill="none" stroke="var(--cafe-luz)" strokeWidth="5" strokeLinecap="round"/>
      </g>
      <g className="xicara-b">
        <path d="m650 656 56 32" stroke="var(--superficie)" strokeWidth="30" strokeLinecap="round"/>
        <circle cx="594" cy="618" r="82" fill="var(--superficie)" filter="url(#mesa-sombra)"/>
        <circle cx="594" cy="618" r="66" fill="var(--cafe-com-leite)"/>
        <path d="M552 594a50 50 0 0 1 44-26" fill="none" stroke="var(--cafe-com-leite-luz)" strokeWidth="5" strokeLinecap="round"/>
      </g>
      <g className="resto" transform="rotate(-24 330 270)" fill="none" stroke="var(--contorno)" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="300" cy="262" r="30" strokeWidth="7"/>
        <g strokeWidth="11">
          <circle cx="352" cy="262" r="21"/>
          <path d="M374 262h82M438 262v20M456 262v16"/>
        </g>
      </g>
    </Desenho>
  );
}
