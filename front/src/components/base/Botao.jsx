/* eslint-disable react-refresh/only-export-components */
// Componente: Botao
// Responsabilidade: ação do app. `principal` uma vez por tela; `contorno` para as demais; `texto` para
//   ação dentro de uma linha; `perigo` só para excluir.
// Depende de: tokens (variáveis CSS), motion/tokens

import styled, { css } from 'styled-components';
import { DUR_CSS, EASE_CSS } from '../../motion/tokens';

const VARIANTES = {
  principal: css`
    background: var(--acao); color: var(--acao-texto);
    &:hover:not(:disabled) { background: color-mix(in srgb, var(--acao) 90%, var(--titulo)); }
  `,
  contorno: css`
    color: var(--acao); box-shadow: inset 0 0 0 1px var(--acao);
    &:hover:not(:disabled) { background: var(--acao-suave); }
  `,
  texto: css`
    color: var(--acao); padding-inline: var(--e2);
    &:hover:not(:disabled) { text-decoration: underline; text-underline-offset: 3px; }
  `,
  perigo: css`
    color: var(--negativo); box-shadow: inset 0 0 0 1px var(--negativo);
    &:hover:not(:disabled) { background: color-mix(in srgb, var(--negativo) 8%, transparent); }
  `,
};

/** Alvo de toque: 44 px. `$variante`: principal | contorno (padrão) | texto | perigo. */
const Botao = styled.button.attrs((p) => ({ type: p.as ? undefined : p.type || 'button' }))`
  display: inline-flex; align-items: center; justify-content: center; gap: var(--e2);
  min-height: 44px; padding: var(--e2) 18px; border: 0; border-radius: var(--raio);
  background: none; font: 700 var(--t-corpo) / 1.25 var(--f-texto); text-decoration: none; cursor: pointer;
  transition: transform ${DUR_CSS.fast} ${EASE_CSS.out}, background ${DUR_CSS.fast};
  svg { flex: none; }
  &:active:not(:disabled) { transform: scale(0.97); }
  &:disabled, &[aria-disabled='true'] { opacity: 0.6; cursor: not-allowed; }
  @media (prefers-reduced-motion: reduce) { transition: none; }
  ${(p) => VARIANTES[p.$variante || 'contorno']}
`;

/** Só ícone: exige `aria-label`. */
export const BotaoIcone = styled(Botao)`
  width: 44px; padding: 0; color: var(--texto); box-shadow: none; border-radius: var(--raio-menor);
  &:hover:not(:disabled) { background: var(--acao-suave); color: var(--acao); }
`;

export default Botao;
