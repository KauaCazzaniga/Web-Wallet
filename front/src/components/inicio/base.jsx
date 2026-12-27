/* eslint-disable react-refresh/only-export-components */
// Componente: base da página inicial
// Responsabilidade: a tipografia da página, a largura, os dois botões e o valor que conta.
// Depende de: components/base/Botao, motion, tokens (variáveis CSS)

import React from 'react';
import styled, { css } from 'styled-components';
import Botao from '../base/Botao';
import { SoLeitor } from '../base/Texto';
import { fmtCurrency } from '../dashboard/dashboardUtils';
import { EASE_CSS } from '../../motion/tokens';

/** Raiz da página. Os elementos soltos usam `:where`, para qualquer componente poder mudá-los. */
export const Pagina = styled.div`
  --secao: clamp(80px, 11vw, 152px);
  min-height: 100vh; background: var(--fundo); color: var(--texto); font: 400 18px / 1.55 var(--f-texto);
  :where(&) :where(h1, h2, h3) {
    margin: 0; color: var(--titulo); font-family: var(--f-titulo); font-weight: 500; letter-spacing: -0.02em; line-height: 1.06; text-wrap: balance;
  }
  :where(&) :where(p, ul, ol) { margin: 0; padding: 0; list-style: none; }
  :where(&) :where(p) { text-wrap: pretty; }
  :where(&) :where(strong, b) { color: var(--titulo); font-weight: 700; }
  ::selection { background: var(--acao); color: var(--acao-texto); }
  :focus-visible { outline-color: var(--p-azul-texto); outline-offset: 3px; }
  main:focus { outline: none; }
  @media (max-width: 760px) { font-size: 17px; }
`;
export const Largura = styled.div`width: min(1160px, 100% - 40px); margin-inline: auto;`;
export const Pular = styled.a`
  position: absolute; left: 16px; top: -80px; z-index: 20; padding: 12px 18px; border-radius: var(--raio); background: var(--acao); color: var(--acao-texto);
  &:focus { top: 12px; }
`;
export const Numero = styled.span`
  font-family: var(--f-titulo); font-weight: 500; color: var(--titulo); white-space: nowrap; font-variant-numeric: tabular-nums;
`;
export const Aviso = styled.p`font-size: 15px; color: var(--apagado);`;

export const Acoes = styled.div`display: flex; flex-wrap: wrap; align-items: center; gap: var(--e3);`;
/** Usar com `$variante="principal"`. */
export const Cheio = styled(Botao)`
  min-height: 48px; padding: 10px 24px; font-size: 17px;
`;
/** Usar com `$variante="texto"`. O traço das duas cores já aparece, curto, e cresce no hover. */
export const Quieto = styled(Botao)`
  min-height: 48px; padding: 10px 12px; font-size: 17px;
  &::before { inset-inline: 12px; transform: scaleX(0.18); }
`;

/**
 * Valor em reais. O leitor de tela ouve sempre o final; o que se vê pode contar até ele (`data-conta`, em useCinema).
 * @param {{ valor: number, de?: number, ate?: number }} props - trecho da cena em que conta
 */
export const Conta = ({ valor, de, ate }) => (
  <Numero>
    <SoLeitor>{fmtCurrency(valor)}</SoLeitor>
    <span aria-hidden="true" data-conta={valor} data-de={de} data-ate={ate}>{fmtCurrency(valor)}</span>
  </Numero>
);

/** Resposta ao gesto (`data-mexe`): a animação só existe para quem aceita movimento. */
export const aoMexer = (animacao, seletor = '') => css`
  @media (prefers-reduced-motion: no-preference) { [data-mexendo] &${seletor} { animation: ${animacao}; } }
`;
/** Camada que acompanha o mouse. `x`/`y`: deslocamento máximo em pixels. */
export const camada = (x, y = x) => css`
  @media (hover: hover) and (prefers-reduced-motion: no-preference) {
    translate: calc(var(--mx, 0) * ${x}px) calc(var(--my, 0) * ${y}px); transition: translate 0.5s ${EASE_CSS.out};
  }
`;
