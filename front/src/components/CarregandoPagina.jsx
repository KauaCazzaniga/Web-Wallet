// Componente: CarregandoPagina
// Responsabilidade: estado de espera enquanto o código de uma rota é baixado
// Depende de: styled-components, tokens (variáveis CSS)

import React from 'react';
import styled, { keyframes } from 'styled-components';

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
  background: var(--fundo);
  color: var(--texto);
  font-size: 0.95rem;
  animation: ${aparecer} 0.2s ease 0.25s both;

  @media (prefers-reduced-motion: reduce) { animation: none; }
`;

export default function CarregandoPagina() {
  return <Espera role="status">Carregando…</Espera>;
}
