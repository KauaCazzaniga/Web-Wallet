// Componente: Lista
// Responsabilidade: seção sem moldura, com total em destaque e itens separados por linha.
//   Um `Item` tem avatar ou ícone (opcional), um <div> com o texto e um <div> final com o valor.
// Depende de: tokens (variáveis CSS), motion/efeitos

import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { linhaViva } from '../../motion/efeitos';
import { DUR_CSS, EASE_CSS } from '../../motion/tokens';

export const Secao = styled.section`display: grid; align-content: start;`;
export const Total = styled.p`margin: 2px 0 var(--e3); font: 500 var(--t-h1) / 1.3 var(--f-titulo); color: var(--titulo);`;
export const Item = styled.li`
  ${linhaViva()}
  display: flex; align-items: center; gap: var(--e3); padding: 11px 0; border-top: 1px solid var(--linha);
  > div { flex: 1; min-width: 0; }
  > div ~ div { flex: none; text-align: right; }
  strong { display: block; font: 500 var(--t-corpo) / 1.35 var(--f-titulo); color: var(--titulo); overflow-wrap: anywhere; }
  small { display: block; font-size: var(--t-mini); color: var(--apagado); }
`;
export const Lista = styled.ul`margin: 0; padding: 0; list-style: none; p + & { margin-top: var(--e3); }`;
/** Caminho para outra tela, no fim de uma seção. */
export const Caminho = styled(Link)`
  position: relative; display: inline-flex; align-items: center; justify-self: start; min-height: 44px; color: var(--acao); font-weight: 600;
  text-decoration: none;
  &::before {
    content: ''; position: absolute; inset: auto 0 7px; height: 2px; border-radius: 1px; background: currentColor;
    transition: background ${DUR_CSS.fast};
  }
  &::after { content: '→'; content: '→' / ''; margin-left: 6px; display: inline-block; transition: transform ${DUR_CSS.base} ${EASE_CSS.mola}; }
  @media (hover: hover) {
    &:hover::before { background: var(--mistura-fina); height: 3px; }
    @media (prefers-reduced-motion: no-preference) { &:hover::after { transform: translateX(5px); } }
  }
`;
