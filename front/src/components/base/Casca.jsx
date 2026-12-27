// Componente: Casca
// Responsabilidade: a moldura de toda tela nova: navegação, largura, tipografia e espaço para a barra
//   inferior. Define o título da aba.
// Depende de: components/base/Navegacao, tokens (variáveis CSS)

import React, { useEffect } from 'react';
import styled from 'styled-components';
import Navegacao from './Navegacao';

const Fundo = styled.div`
  min-height: 100vh; background: var(--fundo); color: var(--texto);
  font: 400 var(--t-corpo) / 1.5 var(--f-texto); font-variant-numeric: tabular-nums;
  padding-bottom: 96px;
  p { margin: 0; }
  @media (max-width: 760px) { padding-bottom: calc(112px + env(safe-area-inset-bottom, 0px)); }
`;
const Conteudo = styled.main`
  max-width: 1184px; margin: 0 auto; padding: 0 32px;
  &:focus { outline: none; }
  @media (max-width: 760px) { padding-inline: 18px; }
`;

/** @param {{ titulo: string, aoLancar?: () => void }} props */
export default function Casca({ titulo, aoLancar, children }) {
  useEffect(() => { document.title = `${titulo} · Waltrix`; }, [titulo]);
  return (
    <Fundo>
      <Navegacao aoLancar={aoLancar} />
      <Conteudo id="conteudo" tabIndex={-1}>{children}</Conteudo>
    </Fundo>
  );
}
