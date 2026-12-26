// Componente: CarregandoPagina
// Responsabilidade: estado de espera enquanto o código de uma rota é baixado
// Depende de: ThemeContext, styled-components

import React, { useContext } from 'react';
import styled, { keyframes } from 'styled-components';
import { ThemeContext } from '../contexts/ThemeContext';

const aparecer = keyframes`
  from { opacity: 0; }
  to   { opacity: 1; }
`;

// O atraso evita um piscar de texto quando a tela já está em cache.
const Espera = styled.div`
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  color: ${p => p.$cor};
  font-size: 0.95rem;
  animation: ${aparecer} 0.2s ease 0.25s both;

  @media (prefers-reduced-motion: reduce) { animation: none; }
`;

export default function CarregandoPagina() {
  const { theme } = useContext(ThemeContext);
  return <Espera role="status" $cor={theme.bodyText}>Carregando…</Espera>;
}
