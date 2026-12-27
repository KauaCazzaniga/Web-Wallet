// Componente: objetos da mesa
// Responsabilidade: as peças da mesa da cozinha, cada uma em seu próprio desenho, para poder se mover sozinha.
//   Tudo é decorativo. Cada peça reage ao mouse e ao toque quando está dentro de um `data-mexe`.
// Depende de: components/inicio/base (aoMexer), tokens (variáveis CSS)

import React from 'react';
import styled, { css, keyframes } from 'styled-components';
import { EASE_CSS } from '../../motion/tokens';
import { fmtCurrency } from '../dashboard/dashboardUtils';
import { aoMexer } from './base';
import { BETO, LUZ } from './exemplo';

const Svg = styled.svg.attrs({ 'aria-hidden': true })`display: block; width: 100%; height: auto; overflow: visible;`;
const eixo = css`transform-box: fill-box; transform-origin: center;`;

const girar = keyframes`30% { transform: rotate(38deg); } 65% { transform: rotate(-9deg); }`;
const balancar = keyframes`20% { transform: translate(7px, -5px) scale(1.05, 0.96); } 45% { transform: translate(-6px, 4px) scale(0.96, 1.05); } 70% { transform: translate(3px, -2px); }`;
const subir = keyframes`0% { opacity: 0; transform: translateY(26px) scaleY(0.7); } 35% { opacity: 0.9; } 100% { opacity: 0; transform: translateY(-46px) scaleY(1.25); }`;

const Xicara = styled(Svg)`
  .corpo { ${eixo} transform-origin: 50% 50%; ${aoMexer(css`${girar} 1s ${EASE_CSS.inOut}`)} }
  .cafe { ${eixo} ${aoMexer(css`${balancar} 1s ${EASE_CSS.inOut}`)} }
  /* O vapor para sozinho em menos de 5 s (WCAG 2.2.2) e volta quando alguém mexe na xícara. */
  .vapor path { opacity: 0; ${eixo} }
  @media (prefers-reduced-motion: no-preference) {
    .vapor path { animation: ${subir} 1.5s 1.5s ease-out 2; }
    .vapor path + path { animation-delay: 1.8s; }
    .vapor path + path + path { animation-delay: 2.05s; }
    [data-mexendo] & .vapor path { animation: ${subir} 1.05s ease-out; }
  }
`;
/** @param {{ leite?: boolean }} props - com leite, a alça fica para o outro lado */
export const XicaraDeCafe = ({ leite }) => (
  <Xicara viewBox="-130 -130 260 260">
    <g className="corpo">
      <circle r="130" fill="none" />
      <path d={leite ? 'm56 38 56 32' : 'M-56-36-112-68'} stroke="var(--superficie)" strokeWidth="30" strokeLinecap="round" />
      <circle r="82" fill="var(--superficie)" />
      <circle r="66" fill={leite ? 'var(--cafe-com-leite)' : 'var(--cafe)'} />
      <g className="cafe"><circle r="50" fill="none" /><path d="M-42-24A50 50 0 0 1 2-50" fill="none" stroke={leite ? 'var(--cafe-com-leite-luz)' : 'var(--cafe-luz)'} strokeWidth="5" strokeLinecap="round" /></g>
    </g>
    <g className="vapor" fill="none" stroke="var(--superficie)" strokeWidth="9" strokeLinecap="round">
      <path d="M-30-8c-16-22 14-34 0-58" /><path d="M2-14c-18-24 16-40 0-66" /><path d="M32-6c-14-20 14-32 2-54" />
    </g>
  </Xicara>
);

const tilintar = keyframes`15% { transform: rotate(16deg); } 35% { transform: rotate(-12deg); } 55% { transform: rotate(8deg); } 75% { transform: rotate(-4deg); }`;
const Molho = styled(Svg)`
  .chave { transform-origin: 32px 32px; ${aoMexer(css`${tilintar} 0.9s ease-out`)} }
  .outra { transform-origin: 32px 32px; ${aoMexer(css`${tilintar} 1s 0.05s ease-out reverse`)} }
`;
export const Chaves = () => (
  <Molho viewBox="-6 -6 210 110">
    <g fill="none" stroke="var(--contorno)" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="32" cy="32" r="30" strokeWidth="7" />
      <g className="outra" stroke="var(--cafe-com-leite)" strokeWidth="9"><path d="M54 54l46 40M84 80l-9 11" /></g>
      <g className="chave" strokeWidth="11"><circle cx="84" cy="32" r="21" /><path d="M106 32h82M170 32v20M188 32v16" /></g>
    </g>
  </Molho>
);

const levantar = keyframes`40%, 70% { transform: rotate(-6deg) translateY(-18px) scale(1.04); }`;
const dobrar = keyframes`40%, 70% { transform: scale(1); }`;
const Papel = styled(Svg)`
  .folha { ${eixo} ${aoMexer(css`${levantar} 1.05s ${EASE_CSS.inOut}`)} }
  .ponta { transform: scale(0); transform-origin: 226px 0; ${aoMexer(css`${dobrar} 1.05s ${EASE_CSS.inOut}`)} }
`;
/** A conta de luz, já paga. `className="selo"` é o carimbo que chega por último na abertura. */
export const ContaDeLuz = () => (
  <Papel viewBox="0 0 226 312">
    <g className="folha">
      <path d="M0 0h226v300l-19-11-19 11-19-11-19 11-18-11-19 11-19-11-19 11-19-11-19 11-27-11Z" fill="var(--superficie)" />
      <path className="ponta" d="M226 0v58L168 0Z" fill="var(--areia)" />
      <text x="26" y="50" fontFamily="var(--f-titulo)" fontSize="27" fontWeight="500" fill="var(--titulo)">Conta de luz</text>
      <path d="M26 74h174" stroke="var(--linha)" strokeWidth="2" />
      <text x="26" y="116" fontFamily="var(--f-titulo)" fontSize="30" fontWeight="500" fill="var(--titulo)">{fmtCurrency(LUZ)}</text>
      <g transform="translate(26 144)">
        <g className="selo">
          <rect width="150" height="42" rx="21" fill="var(--p-rosa-fundo)" />
          <circle cx="21" cy="21" r="14" fill="var(--p-rosa-vivo)" />
          <path d="m15 21 4.5 4.5 8-9" fill="none" stroke="var(--titulo)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <text x="44" y="27" fontFamily="var(--f-texto)" fontSize="17" fontWeight="700" fill="var(--p-rosa-texto)">{BETO.curto} pagou</text>
        </g>
      </g>
      <path d="M26 218h120M26 240h84" stroke="var(--trilho)" strokeWidth="7" strokeLinecap="round" />
    </g>
  </Papel>
);

const farfalhar = keyframes`25% { transform: rotate(9deg); } 60% { transform: rotate(-6deg); }`;
const Verde = styled(Svg)`.copa { transform-origin: 0 0; ${aoMexer(css`${farfalhar} 1.1s ${EASE_CSS.inOut}`)} }`;
const FOLHA = 'M0-18C34-46 34-92 0-128C-34-92-34-46 0-18Z';
/** Vaso visto de cima. */
export const Vaso = () => (
  <Verde viewBox="-130 -130 260 260">
    <circle r="62" fill="var(--cafe-com-leite)" /><circle r="50" fill="var(--cafe)" />
    <g className="copa">
      {[0, 60, 120, 180, 240, 300].map((g) => <path key={g} d={FOLHA} transform={`rotate(${g})`} fill="var(--folha)" />)}
      {[30, 90, 150, 210, 270, 330].map((g) => <path key={g} d={FOLHA} transform={`rotate(${g}) scale(0.66)`} fill="var(--folha-luz)" />)}
    </g>
  </Verde>
);

const pular = keyframes`35% { transform: translateY(-14px) rotate(-7deg); } 70% { transform: translateY(2px) rotate(2deg); }`;
const Prato = styled(Svg)`.fatia { ${eixo} ${aoMexer(css`${pular} 0.9s ${EASE_CSS.inOut}`)} }`;
const FATIA = 'M-44 40V-8C-66-22-50-52-22-46C-10-54 10-54 22-46C50-52 66-22 44-8V40Q44 48 36 48H-36Q-44 48-44 40Z';
export const PaoNoPrato = () => (
  <Prato viewBox="-130 -130 260 260">
    <circle r="120" fill="var(--superficie)" /><circle r="92" fill="none" stroke="var(--linha)" strokeWidth="2" />
    <g transform="translate(-20 -14) rotate(-14)"><path d={FATIA} fill="var(--cafe-luz)" /><path d={FATIA} transform="scale(0.84)" fill="var(--cafe-com-leite-luz)" /></g>
    <g className="fatia"><g transform="translate(24 20) rotate(16)"><path d={FATIA} fill="var(--cafe-luz)" /><path d={FATIA} transform="scale(0.84)" fill="var(--cafe-com-leite-luz)" /></g></g>
  </Prato>
);

/** O tampo: o círculo e os veios da madeira. */
export const Tampo = () => (
  <Svg viewBox="0 0 980 980">
    <clipPath id="mesa-tampo"><circle cx="490" cy="490" r="480" /></clipPath>
    <circle cx="490" cy="490" r="480" fill="var(--areia)" />
    <g clipPath="url(#mesa-tampo)" fill="none" stroke="var(--linha)" strokeWidth="2">
      <path d="M-10 214c260 28 420-34 1010 12M-10 372c330-26 560 40 1010-8M-10 566c300 34 620-30 1010 10M-10 742c360-24 540 34 1010-4M-10 868c300 14 620-22 1010 6" />
      <circle cx="490" cy="490" r="462" />
    </g>
  </Svg>
);
