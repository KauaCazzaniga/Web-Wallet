/* eslint-disable react-refresh/only-export-components */
// Componente: Botao
// Responsabilidade: ação do app. `destaque` (a mistura das duas cores) só para o Lançar; `principal` uma vez por tela; `contorno` para as demais; `texto` para
//   ação dentro de uma linha; `perigo` só para excluir.
// Depende de: tokens (variáveis CSS), motion/tokens, motion/efeitos

import styled, { css } from 'styled-components';
import { comMouse, comMovimento, onda } from '../../motion/efeitos';
import { DUR_CSS, EASE_CSS } from '../../motion/tokens';

const VIVO = ":not(:disabled):not([aria-disabled='true'])";
/** Botão cheio: ergue-se com a sombra da própria cor. */
const cheio = (cor) => comMouse`
  &:hover${VIVO} { box-shadow: 0 8px 20px -8px ${cor}; }
  ${comMovimento`&:hover${VIVO}:not(:active) { transform: translateY(-2px); }`}
`;
const VARIANTES = {
  destaque: css`
    background: var(--mistura) 50% 0 / 125% 100%; color: var(--tinta);
    transition-property: transform, background-position, box-shadow;
    ${cheio('transparent')}
    /* A luz corre de uma cor para a outra, e cada lado projeta a sua sombra. */
    ${comMouse`&:hover${VIVO} { background-position: 100% 0; box-shadow: -8px 9px 20px -9px var(--brilho-inicio), 8px 9px 20px -9px var(--brilho-fim); }`}
  `,
  principal: css`
    background: var(--acao); color: var(--acao-texto);
    ${cheio('var(--acao)')}
    ${comMouse`&:hover${VIVO} { background: color-mix(in srgb, var(--acao) 90%, var(--titulo)); }`}
  `,
  contorno: css`
    color: var(--acao); box-shadow: inset 0 0 0 1px var(--acao);
    ${comMouse`&:hover${VIVO} { background: var(--acao-suave); box-shadow: inset 0 0 0 2px var(--acao); }`}
  `,
  texto: css`
    color: var(--acao); padding-inline: var(--e2);
    /* Sublinhado nas duas cores, que cresce a partir da esquerda. */
    &::before {
      content: ''; position: absolute; inset: auto var(--e2) 7px; height: 3px; border-radius: 2px; background: var(--mistura-fina);
      transform: scaleX(0); transform-origin: left; transition: transform ${DUR_CSS.base} ${EASE_CSS.out};
    }
    ${comMouse`&:hover${VIVO}::before { transform: none; }`}
  `,
  perigo: css`
    color: var(--negativo); box-shadow: inset 0 0 0 1px var(--negativo);
    ${comMouse`&:hover${VIVO} { background: color-mix(in srgb, var(--negativo) 8%, transparent); box-shadow: inset 0 0 0 2px var(--negativo); }`}
  `,
};

/** Alvo de toque: 44 px. `$variante`: destaque | principal | contorno (padrão) | texto | perigo. */
const Botao = styled.button.attrs((p) => ({ type: p.as ? undefined : p.type || 'button' }))`
  display: inline-flex; align-items: center; justify-content: center; gap: var(--e2);
  min-height: 44px; padding: var(--e2) 18px; border: 0; border-radius: var(--raio);
  background: none; font: 700 var(--t-corpo) / 1.25 var(--f-texto); text-decoration: none; cursor: pointer;
  transition: transform ${DUR_CSS.fast} ${EASE_CSS.out}, background ${DUR_CSS.fast}, box-shadow ${DUR_CSS.fast}, color ${DUR_CSS.fast};
  -webkit-tap-highlight-color: transparent;
  ${onda()}
  svg { flex: none; transition: transform ${DUR_CSS.base} ${EASE_CSS.mola}; }
  &:active${VIVO} { transform: scale(0.96); }
  &:disabled, &[aria-disabled='true'] { opacity: 0.6; cursor: not-allowed; }
  @media (prefers-reduced-motion: reduce) { &, &::before, svg { transition: none; } &:active${VIVO} { transform: none; } }
  ${(p) => VARIANTES[p.$variante || 'contorno']}
`;

/** Só ícone: exige `aria-label`. */
export const BotaoIcone = styled(Botao)`
  width: 44px; padding: 0; color: var(--texto); box-shadow: none; border-radius: var(--raio-menor);
  ${comMouse`&:hover${VIVO} { background: var(--acao-suave); color: var(--acao); box-shadow: none; }`}
  ${comMouse`${comMovimento`&:hover${VIVO} svg { transform: scale(1.16); }`}`}
`;

export default Botao;
