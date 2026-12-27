// Hook: useDeslizar
// Responsabilidade: a marca da opção escolhida desliza da anterior até a nova (FLIP, só `transform`).
// Depende de: motion/tokens, useReducedMotion. Sem Web Animations (jsdom), a marca só troca de lugar.

import { useLayoutEffect, useRef } from 'react';
import { DUR, EASE_CSS } from './tokens';
import { useReducedMotion } from './useReducedMotion';

/**
 * @param {string} valor - opção escolhida
 * @returns {React.RefObject} ref da marca, desenhada dentro da opção escolhida
 */
export function useDeslizar(valor) {
  const ref = useRef(null);
  const anterior = useRef(null);
  const reduzido = useReducedMotion();

  useLayoutEffect(() => {
    const marca = ref.current;
    const opcao = marca?.parentElement;
    if (!opcao) { anterior.current = null; return; }
    const agora = { x: opcao.offsetLeft, y: opcao.offsetTop, l: opcao.offsetWidth };
    const antes = anterior.current;
    anterior.current = agora;
    if (!antes || !agora.l || reduzido || !marca.animate || (antes.x === agora.x && antes.y === agora.y)) return;
    marca.animate(
      [{ transform: `translate(${antes.x - agora.x}px, ${antes.y - agora.y}px) scaleX(${antes.l / agora.l})` }, { transform: 'none' }],
      { duration: DUR.slow * 1000, easing: EASE_CSS.mola },
    );
  }, [valor, reduzido]);

  return ref;
}
