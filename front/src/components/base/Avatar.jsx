// Componente: Avatar
// Responsabilidade: a pessoa em um círculo com a cor e a inicial dela. A inicial garante que a cor
//   nunca seja a única pista.
// Depende de: utils/pessoas, motion/tokens

import React from 'react';
import styled from 'styled-components';
import { DUR_CSS, EASE_CSS } from '../../motion/tokens';
import { corDe } from '../../utils/pessoas';

const Circulo = styled.span`
  display: inline-grid; place-items: center; flex: none; width: 32px; height: 32px; border-radius: 50%;
  background: ${(p) => p.$cor}; color: var(--tinta); font: 600 14px var(--f-titulo);
  transition: transform ${DUR_CSS.base} ${EASE_CSS.mola}, box-shadow ${DUR_CSS.fast};
  @media (hover: hover) {
    li:hover > &, button:hover > & { box-shadow: 0 0 0 2px var(--superficie), 0 0 0 4px ${(p) => p.$anel}; }
    @media (prefers-reduced-motion: no-preference) { li:hover > &, button:hover > & { transform: scale(1.06); } }
  }
`;

/** @param {{ pessoa: object|null, decorativo?: boolean }} props - `decorativo` quando o nome já está escrito ao lado */
export default function Avatar({ pessoa, decorativo = false }) {
  const acesso = decorativo ? { 'aria-hidden': true } : { role: 'img', 'aria-label': pessoa?.curto || 'Pessoa' };
  return <Circulo $cor={corDe(pessoa, 'vivo')} $anel={corDe(pessoa, 'forte')} {...acesso}>{pessoa?.inicial || '?'}</Circulo>;
}
