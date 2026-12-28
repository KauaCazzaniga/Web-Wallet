// Componente: cenas da página inicial
// Responsabilidade: os desenhos que acompanham cada trecho: a lista de mercado, as entradas do cinema, o Pix que vai
//   e volta, as duas cadeiras, a planta que cresce e a janela à noite. Todos decorativos: o texto diz o mesmo.
//   As partes marcadas com `data-entra` chegam com a rolagem; dentro de um `data-mexe`, reagem ao mouse e ao toque.
// Depende de: components/inicio/base (aoMexer), tokens (variáveis CSS)

import React from 'react';
import styled, { css, keyframes } from 'styled-components';
import { EASE_CSS } from '../../motion/tokens';
import { aoMexer } from './base';

const Svg = styled.svg.attrs({ 'aria-hidden': true })`
  display: block; width: 100%; height: auto; overflow: visible;
  [data-entra], .a, .b, .papel, .moeda, .copa { transform-box: fill-box; transform-origin: center; }
`;
const gesto = (quadros, tempo = '0.9s', espera = '0s') => aoMexer(css`${quadros} ${tempo} ${espera} ${EASE_CSS.inOut}`);

const aceno = keyframes`30% { transform: rotate(-5deg) translateY(-6px); } 65% { transform: rotate(3deg); }`;
const Lista = styled(Svg)`.papel { ${gesto(aceno)} }`;
const COMPRAS = [104, 84, 118, 70];
export const ListaDeMercado = () => (
  <Lista viewBox="0 0 220 250">
    <g className="papel">
      <path d="M14 14h192v222H14Z" fill="var(--fundo)" transform="rotate(4)" />
      <path d="M14 10h192v222H14Z" fill="var(--areia)" />
      <text x="36" y="50" fontFamily="var(--f-titulo)" fontSize="23" fontWeight="500" fill="var(--titulo)">Mercado</text>
      {COMPRAS.map((l, i) => (
        <g key={l} transform={`translate(36 ${74 + i * 37})`}>
          <rect width="22" height="22" rx="6" fill="var(--superficie)" stroke="var(--contorno)" strokeWidth="2" />
          <path d="m4 11 6 6 13-17" fill="none" stroke="var(--p-rosa-texto)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" data-entra="cresce" data-de={0.3 + i * 0.035} data-ate={0.35 + i * 0.035} />
          <path d={`M38 11h${l}`} stroke="var(--cafe-com-leite)" strokeWidth="8" strokeLinecap="round" />
        </g>
      ))}
    </g>
  </Lista>
);

const abreA = keyframes`50% { transform: rotate(-9deg) translate(-12px, -6px); }`;
const abreB = keyframes`50% { transform: rotate(9deg) translate(12px, 6px); }`;
const Par = styled(Svg)`.a { ${gesto(abreA)} } .b { ${gesto(abreB)} }`;
const ENTRADA = 'M8 0H190a8 8 0 0 1 8 8V30a14 14 0 0 0 0 28V80a8 8 0 0 1-8 8H8a8 8 0 0 1-8-8V58a14 14 0 0 0 0-28V8a8 8 0 0 1 8-8Z';
const Entrada = ({ cor, forte, texto }) => (
  <>
    <path d={ENTRADA} fill={cor} /><path d="M146 12v64" stroke={forte} strokeWidth="2.5" strokeDasharray="5 6" />
    <text x="24" y="40" fontFamily="var(--f-titulo)" fontSize="23" fontWeight="500" fill="var(--titulo)">Cinema</text>
    <text x="24" y="63" fontFamily="var(--f-texto)" fontSize="15" fontWeight="700" fill="var(--texto)">sexta, 20h</text>
    <text x="172" y="51" textAnchor="middle" fontFamily="var(--f-titulo)" fontSize="20" fontWeight="500" fill="var(--titulo)">{texto}</text>
  </>
);
export const DuasEntradas = () => (
  <Par viewBox="0 0 250 210">
    <g transform="translate(16 20) rotate(-7)"><g data-entra="esquerda" data-de="0.2" data-ate="0.4"><g className="a"><Entrada cor="var(--p-azul-vivo)" forte="var(--p-azul-forte)" texto="F7" /></g></g></g>
    <g transform="translate(36 106) rotate(5)"><g data-entra="direita" data-de="0.24" data-ate="0.44"><g className="b"><Entrada cor="var(--p-rosa-vivo)" forte="var(--p-rosa-forte)" texto="F8" /></g></g></g>
  </Par>
);

const vaiEVolta = keyframes`45%, 55% { transform: translateX(134px); }`;
const Troca = styled(Svg)`.moeda { ${gesto(vaiEVolta, '1.05s')} }`;
export const PixEntreVoces = () => (
  <Troca viewBox="0 0 270 170">
    <circle cx="68" cy="85" r="64" fill="var(--p-azul-vivo)" /><circle cx="202" cy="85" r="64" fill="var(--p-rosa-vivo)" />
    <path d="M68 85h134" stroke="var(--titulo)" strokeWidth="3" strokeDasharray="1 11" strokeLinecap="round" />
    <g className="moeda"><g data-entra="esquerda" data-de="0.22" data-ate="0.42">
      <circle cx="68" cy="85" r="30" fill="var(--superficie)" stroke="var(--titulo)" strokeWidth="3" />
      <text x="68" y="92" textAnchor="middle" fontFamily="var(--f-titulo)" fontSize="19" fontWeight="600" fill="var(--titulo)">R$</text>
    </g></g>
  </Troca>
);

const puxaA = keyframes`45% { transform: translateX(-22px); }`;
const puxaB = keyframes`45% { transform: translateX(22px); }`;
const oscila = keyframes`25% { transform: rotate(7deg); } 60% { transform: rotate(-5deg); }`;
const Cadeiras = styled(Svg)`
  .a { ${gesto(puxaA)} } .b { ${gesto(puxaB)} }
  .lustre { transform-box: fill-box; transform-origin: 50% 0; ${gesto(oscila, '1.1s')} }
`;
/** De lado, virada para a direita. */
const Cadeira = ({ cor, forte }) => (
  <>
    <path d="M22 128 16 212M84 128l6 84" stroke={forte} strokeWidth="9" strokeLinecap="round" /><path d="M18 122 6 26" stroke={forte} strokeWidth="11" strokeLinecap="round" />
    <path d="M14 96 7 36" stroke={cor} strokeWidth="20" strokeLinecap="round" /><rect x="10" y="112" width="86" height="19" rx="9.5" fill={cor} />
  </>
);
const Canequinha = ({ cor }) => <><path d="M2 8c-13-2-13 17 0 15" fill="none" stroke={cor} strokeWidth="5" /><path d="M0 0H26V22a8 8 0 0 1-8 8H8A8 8 0 0 1 0 22Z" fill={cor} /></>;
export const DuasCadeiras = () => (
  <Cadeiras viewBox="0 0 440 270">
    <g className="lustre"><path d="M220 0V40" stroke="var(--contorno)" strokeWidth="3" /><path d="M176 74a44 40 0 0 1 88 0Z" fill="var(--cafe-com-leite)" /></g>
    <path d="M60 263H380" stroke="var(--linha)" strokeWidth="4" strokeLinecap="round" />
    <g className="a"><g data-entra="encosta" data-de="0.08" data-ate="0.4"><g transform="translate(46 44)"><Cadeira cor="var(--p-azul-vivo)" forte="var(--p-azul-forte)" /></g></g></g>
    <g className="b"><g data-entra="encostaVolta" data-de="0.08" data-ate="0.4"><g transform="translate(394 44) scale(-1 1)"><Cadeira cor="var(--p-rosa-vivo)" forte="var(--p-rosa-forte)" /></g></g></g>
    <path d="M220 142V252M186 258h68" stroke="var(--cafe-luz)" strokeWidth="13" strokeLinecap="round" /><rect x="116" y="130" width="208" height="16" rx="8" fill="var(--cafe-com-leite)" />
    <g transform="translate(168 100)"><Canequinha cor="var(--p-azul-vivo)" /></g><g transform="translate(272 100) scale(-1 1)"><Canequinha cor="var(--p-rosa-vivo)" /></g>
  </Cadeiras>
);

const vento = keyframes`30% { transform: rotate(5deg); } 65% { transform: rotate(-4deg); }`;
const Verde = styled(Svg)`
  .copa { transform-origin: 50% 100%; ${gesto(vento, '1.1s')} }
  .caule { transform-origin: 50% 100%; }
  .e { transform-origin: 100% 100%; } .d { transform-origin: 0% 100%; }
`;
/** Uma folha por regra. */
const FOLHAS = [[250, 'd'], [196, 'e'], [142, 'd'], [88, 'e']];
export const PlantaQueCresce = () => (
  <Verde viewBox="0 0 220 380">
    <g className="copa">
      <path className="caule" d="M110 290C104 220 116 150 110 46" fill="none" stroke="var(--folha)" strokeWidth="8" strokeLinecap="round" data-entra="brota" data-de="0.12" data-ate="0.5" />
      {FOLHAS.map(([y, lado], i) => (
        <path
          key={y} className={lado} fill={i % 2 ? 'var(--folha-luz)' : 'var(--folha)'} data-entra="cresce" data-de={0.2 + i * 0.07} data-ate={0.32 + i * 0.07}
          d={lado === 'd' ? `M112 ${y}C112 ${y - 52} 152 ${y - 70} 200 ${y - 58}C196 ${y - 14} 156 ${y + 6} 112 ${y}Z` : `M108 ${y}C108 ${y - 52} 68 ${y - 70} 20 ${y - 58}C24 ${y - 14} 64 ${y + 6} 108 ${y}Z`}
        />
      ))}
      <path d="M110 52C84 34 88 8 110 0C132 8 136 34 110 52Z" fill="var(--folha)" data-entra="cresce" data-de="0.46" data-ate="0.56" />
    </g>
    <path d="M50 284H170L156 372a10 10 0 0 1-10 8H74a10 10 0 0 1-10-8Z" fill="var(--cafe-com-leite)" /><rect x="42" y="270" width="136" height="28" rx="10" fill="var(--cafe-luz)" />
  </Verde>
);

const brindaA = keyframes`40% { transform: translateX(-14px) rotate(-9deg); } 65% { transform: translateX(5px) rotate(5deg); }`;
const brindaB = keyframes`40% { transform: translateX(14px) rotate(9deg); } 65% { transform: translateX(-5px) rotate(-5deg); }`;
const Noite = styled(Svg)`.a { ${gesto(brindaA)} } .b { ${gesto(brindaB)} }`;
const Caneca = ({ cor, forte }) => (
  <>
    <path d="M6 26C-32 22-32 72 10 66" fill="none" stroke={forte} strokeWidth="11" strokeLinecap="round" />
    <path d="M0 0H84V74a22 22 0 0 1-22 22H22A22 22 0 0 1 0 74Z" fill={cor} /><path d="M0 0H84V13H0Z" fill={forte} />
  </>
);
const ESTRELAS = [[92, 96, 3.5], [138, 58, 2.5], [306, 172, 3], [84, 190, 2.5], [326, 82, 2.5], [150, 236, 3]];
export const JanelaANoite = () => (
  <Noite viewBox="0 0 400 460">
    <clipPath id="janela-vidro"><path d="M50 390V170a150 150 0 0 1 300 0V390Z" /></clipPath>
    <path d="M34 400V170a166 166 0 0 1 332 0V400Z" fill="var(--superficie)" />
    <g clipPath="url(#janela-vidro)">
      <path d="M50 390V20H350V390Z" fill="var(--noite)" />
      {ESTRELAS.map(([x, y, r], i) => <circle key={x} cx={x} cy={y} r={r} fill="var(--areia)" data-entra="cresce" data-de={0.4 + i * 0.07} data-ate={0.55 + i * 0.07} />)}
      <g data-entra="nasce" data-de="0.15" data-ate="0.9"><circle cx="238" cy="128" r="44" fill="var(--areia)" /><circle cx="224" cy="116" r="8" fill="var(--linha)" /><circle cx="252" cy="142" r="12" fill="var(--linha)" /></g>
    </g>
    <path d="M200 6V396M42 214H358" stroke="var(--superficie)" strokeWidth="12" />
    <rect x="0" y="396" width="400" height="26" rx="8" fill="var(--cafe-com-leite)" />
    <g className="a"><g data-entra="encosta" data-de="0.2" data-ate="0.95"><g transform="translate(113 300)"><Caneca cor="var(--p-azul-vivo)" forte="var(--p-azul-forte)" /></g></g></g>
    <g className="b"><g data-entra="encostaVolta" data-de="0.2" data-ate="0.95"><g transform="translate(287 300) scale(-1 1)"><Caneca cor="var(--p-rosa-vivo)" forte="var(--p-rosa-forte)" /></g></g></g>
  </Noite>
);
