// Hook: useEntradaNoViewport
// Responsabilidade: detectar a PRIMEIRA entrada de um elemento no viewport (one-shot) e
//   dizer se animação de entrada é possível neste ambiente. Reanimar ao rolar de volta faz
//   a página parecer instável — por isso a observação é desligada assim que dispara.
// Depende de: react (IntersectionObserver do browser)

import { useCallback, useRef, useState } from 'react';

/** Há IntersectionObserver? Sem ele não existe gatilho de scroll — entra já visível. */
export const suportaObservador = () =>
  typeof window !== 'undefined' && typeof window.IntersectionObserver === 'function';

/**
 * Visibilidade one-shot por IntersectionObserver.
 *
 * Usa callback ref (e não `useRef` + efeito) porque os blocos desta página são montados
 * depois do carregamento dos dados — um efeito no mount inicial observaria um nó que
 * ainda não existe.
 *
 * @param {{ amount?: number, rootMargin?: string }} [opcoes]
 *   `amount` = fração do elemento que precisa aparecer para disparar.
 * @returns {{ ref: Function, visivel: boolean, animavel: boolean }}
 *   `animavel` é false quando não há observador — nesse caso `visivel` já nasce true e
 *   quem anima deve renderizar o estado final direto, sem transição.
 */
export function useEntradaNoViewport({ amount = 0.12, rootMargin = '0px 0px -40px 0px' } = {}) {
  const [animavel] = useState(suportaObservador);
  const [visivel, setVisivel] = useState(() => !suportaObservador());
  const observadorRef = useRef(null);

  const ref = useCallback((elemento) => {
    if (observadorRef.current) {
      observadorRef.current.disconnect();
      observadorRef.current = null;
    }
    if (!elemento || !suportaObservador()) return;

    observadorRef.current = new IntersectionObserver(
      ([entrada]) => {
        if (!entrada?.isIntersecting) return;
        setVisivel(true);
        observadorRef.current?.disconnect();
        observadorRef.current = null;
      },
      { threshold: amount, rootMargin },
    );
    observadorRef.current.observe(elemento);
  }, [amount, rootMargin]);

  return { ref, visivel, animavel };
}
