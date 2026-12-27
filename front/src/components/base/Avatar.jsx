// Componente: Avatar
// Responsabilidade: a pessoa em um círculo com a cor e a inicial dela. A inicial garante que a cor
//   nunca seja a única pista.
// Depende de: utils/pessoas

import React from 'react';
import styled from 'styled-components';
import { corDe } from '../../utils/pessoas';

const Circulo = styled.span`
  display: inline-grid; place-items: center; flex: none; width: 32px; height: 32px; border-radius: 50%;
  background: ${(p) => p.$cor}; color: var(--titulo); font: 600 14px var(--f-titulo);
`;

/** @param {{ pessoa: object|null, decorativo?: boolean }} props - `decorativo` quando o nome já está escrito ao lado */
export default function Avatar({ pessoa, decorativo = false }) {
  const acesso = decorativo ? { 'aria-hidden': true } : { role: 'img', 'aria-label': pessoa?.curto || 'Pessoa' };
  return <Circulo $cor={corDe(pessoa)} {...acesso}>{pessoa?.inicial || '?'}</Circulo>;
}
