// Componente: base da página inicial
// Responsabilidade: a tipografia da página, a largura, os dois botões e a entrada ao rolar.
// Depende de: components/base/Botao, motion, tokens (variáveis CSS)

import styled, { css, keyframes } from 'styled-components';
import Botao from '../base/Botao';
import { EASE_CSS, REVEAL_Y } from '../../motion/tokens';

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

const entrar = keyframes`from { opacity: 0; transform: translateY(${REVEAL_Y}px); }`;
/** Entra conforme a rolagem. Sem suporte, ou com movimento reduzido, o bloco já está no lugar. */
export const aoRolar = css`
  @media (prefers-reduced-motion: no-preference) {
    @supports (animation-timeline: view()) {
      animation: ${entrar} ${EASE_CSS.out} both; animation-timeline: view(); animation-range: entry 0% entry 70%;
    }
  }
`;
