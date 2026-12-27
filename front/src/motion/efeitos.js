// Módulo: motion/efeitos
// Responsabilidade: as respostas ao mouse e ao toque, iguais em todo o app: onda que nasce no ponto
//   tocado, elemento que se ergue e linha que acende. Só CSS; a posição vem de motion/ponteiro.
// Depende de: motion/tokens, styled-components, variáveis `--x`/`--y` de motion/ponteiro
//
// Hover fica dentro de `(hover: hover)`: no celular ele grudaria depois do toque.

import { css, keyframes } from 'styled-components';
import { DUR_CSS, EASE_CSS } from './tokens';

/** Onda a partir do ponto tocado. Ocupa o `::after`. `cor` tem de contrastar com o fundo do elemento. */
export const onda = (cor = 'currentColor') => css`
  position: relative; overflow: hidden;
  &::after {
    content: ''; position: absolute; left: var(--x, 50%); top: var(--y, 50%); width: 240px; height: 240px; margin: -120px 0 0 -120px;
    border-radius: 50%; background: ${cor}; opacity: 0; transform: scale(1.4); pointer-events: none;
    transition: transform 0.6s ${EASE_CSS.out}, opacity 0.6s;
  }
  &:active:not(:disabled):not([aria-disabled='true'])::after { opacity: 0.24; transform: scale(0.12); transition: none; }
  @media (prefers-reduced-motion: reduce) { &::after { display: none; } }
`;

/** Conteúdo só para quem tem mouse. */
export const comMouse = (...regra) => css`@media (hover: hover) { ${css(...regra)} }`;

/** Conteúdo só para quem aceita movimento. */
export const comMovimento = (...regra) => css`@media (prefers-reduced-motion: no-preference) { ${css(...regra)} }`;

/**
 * Linha de lista que acende sob o mouse, sem empurrar nada. Ocupa o `::before`.
 * `clicavel` acrescenta a marca na cor de ação à esquerda: só para a linha que é um link inteiro.
 */
export const linhaViva = ({ clicavel = false } = {}) => css`
  position: relative; isolation: isolate;
  &::before {
    content: ''; position: absolute; z-index: -1; inset: 0 -12px; border-radius: var(--raio-menor); pointer-events: none;
    background: ${clicavel ? 'linear-gradient(90deg, var(--acao) 0 4px, transparent 4px), ' : ''}var(--realce, var(--acao-suave));
    opacity: 0; transition: opacity ${DUR_CSS.fast};
  }
  @media (hover: hover) { &:hover::before { opacity: 1; } }
  ${clicavel && css`&:active::before { opacity: 1; background: color-mix(in srgb, var(--acao) 18%, var(--superficie)); }`}
`;

export const riscar = keyframes`from { transform: scaleX(0); }`;
export const pousar = keyframes`from { transform: scale(0.8); } 60% { transform: scale(1.06); }`;

/** Traço de marca-texto atrás de um valor. Um por tela: é o que a pessoa precisa ler primeiro. */
export const marcaTexto = css`
  position: relative; isolation: isolate; white-space: nowrap;
  &::before {
    content: ''; position: absolute; z-index: -1; inset: 48% -3px 2px; border-radius: 3px 8px 4px 7px; background: var(--marca-texto);
    transform-origin: left; animation: ${riscar} 0.55s 0.35s ${EASE_CSS.out} backwards;
  }
  @media (prefers-reduced-motion: reduce) { &::before { animation: none; } }
`;
