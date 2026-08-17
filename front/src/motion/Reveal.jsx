// Componente: Reveal
// Responsabilidade: único lugar que decide COMO as coisas aparecem — entrada no viewport
//   com opacidade + deslocamento vertical, escalonada por índice, uma vez só.
// Depende de: motion/react, motion/tokens, motion/useReducedMotion, motion/useEntradaNoViewport

import React from 'react';
import { motion } from 'motion/react';
import { DUR, EASE, REVEAL_Y, atraso } from './tokens';
import { useReducedMotion } from './useReducedMotion';
import { useEntradaNoViewport } from './useEntradaNoViewport';

/**
 * Entrada de um bloco ao aparecer no viewport.
 *
 * Contrato de acessibilidade: com `prefers-reduced-motion` ligado o conteúdo é renderizado
 * **visível e estático** — nunca fica em branco esperando um gatilho que não vai animar.
 * O mesmo vale em ambiente sem `IntersectionObserver`: sem gatilho de scroll, entra pronto.
 *
 * @param {React.ReactNode} children
 * @param {number}  [index]  - posição na sequência escalonada (0 = primeiro)
 * @param {number}  [delay]  - atraso extra em segundos, somado ao escalonamento
 * @param {number}  [y]      - deslocamento inicial em px
 * @param {number}  [amount] - fração visível necessária para disparar
 * @param {string}  [as]     - tag do elemento raiz ('div', 'section', 'li'…)
 */
export default function Reveal({
  children,
  index = 0,
  delay = 0,
  y = REVEAL_Y,
  amount = 0.12,
  as = 'div',
  ...resto
}) {
  const reduzido = useReducedMotion();
  const { ref, visivel, animavel } = useEntradaNoViewport({ amount });

  // Corte seco: sem deslocamento, sem mola, sem estado intermediário.
  if (reduzido) {
    const Tag = as;
    return <Tag data-reveal="estatico" {...resto}>{children}</Tag>;
  }

  const Elemento = motion[as] || motion.div;

  return (
    <Elemento
      ref={ref}
      data-reveal={visivel ? 'visivel' : 'oculto'}
      // `initial={false}` monta já no estado final: é o caminho de quem não tem observador.
      initial={animavel ? { opacity: 0, y } : false}
      animate={visivel ? { opacity: 1, y: 0 } : { opacity: 0, y }}
      transition={{ duration: DUR.base, ease: EASE.out, delay: delay + atraso(index) }}
      {...resto}
    >
      {children}
    </Elemento>
  );
}
