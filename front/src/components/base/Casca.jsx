// Componente: Casca
// Responsabilidade: a moldura de toda tela nova: navegação, largura, tipografia e espaço para a barra
//   inferior. Define o título da aba.
// Depende de: components/base/Navegacao, styles/tokens

import React, { useEffect } from 'react';
import styled from 'styled-components';
import Navegacao from './Navegacao';
import { LARGURA } from '../../styles/tokens';

const Fundo = styled.div`
  min-height: 100vh; color: var(--texto);
  /* Um clarão de cada cor no topo. Usa só tons em que todo texto já passa no contraste. */
  background:
    radial-gradient(46rem 26rem at 100% -4rem, var(--clarao-fim), transparent 72%),
    radial-gradient(46rem 26rem at 0 -4rem, var(--clarao-inicio), transparent 72%), var(--fundo);
  ::selection { background: var(--acao); color: var(--acao-texto); }
  font: 400 var(--t-corpo) / 1.5 var(--f-texto); font-variant-numeric: tabular-nums;
  /* A folga é a da barra da cor em teste (casa/BarraDaPrevia). */
  padding-bottom: calc(96px + var(--folga-da-previa, 0px));
  @media (max-width: 760px) { padding-bottom: calc(112px + var(--folga-da-previa, 0px) + env(safe-area-inset-bottom, 0px)); }
`;
const Conteudo = styled.main`
  max-width: ${LARGURA.maxima}; margin: 0 auto; padding: 0 ${LARGURA.margem};
  &:focus { outline: none; }
  @media (max-width: 760px) { padding-inline: 18px; }
`;

/** @param {{ titulo: string }} props */
export default function Casca({ titulo, children }) {
  useEffect(() => { document.title = `${titulo} · Waltrix`; }, [titulo]);
  return (
    <Fundo>
      <Navegacao />
      <Conteudo id="conteudo" tabIndex={-1}>{children}</Conteudo>
    </Fundo>
  );
}
