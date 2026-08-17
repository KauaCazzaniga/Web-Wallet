// Hook: useCountUp
// Responsabilidade: Anima um valor numérico de seu estado anterior até o novo valor alvo
import { useEffect, useRef, useState } from 'react';

export function useCountUp(target, duration = 400) {
  const [value, setValue]    = useState(target);
  const prevRef              = useRef(target);
  const currentRef           = useRef(target); // rastreia o valor intermediário exibido
  const rafRef               = useRef(null);

  useEffect(() => {
    const from = prevRef.current;
    const to   = target;
    if (from === to) return;

    const start = performance.now();
    const animate = (now) => {
      // `t` precisa ser sempre uma fração em [0, 1]:
      // - `duration <= 0` significa "sem animação" (caminho de `prefers-reduced-motion` e de
      //   ambiente sem IntersectionObserver) — dividir por zero daria NaN/±Infinity;
      // - o timestamp do rAF pode vir ANTES do `performance.now()` capturado aqui, e um `t`
      //   negativo faz `1 - (1 - t)³` explodir.
      // Sem os dois limites o valor exibido chega a renderizar "-R$ ∞" na tela.
      const progresso = duration > 0 ? (now - start) / duration : 1;
      const t    = Math.min(Math.max(progresso, 0), 1);
      const ease = 1 - Math.pow(1 - t, 3);
      const next = from + (to - from) * ease;
      currentRef.current = next;
      setValue(next);
      if (t < 1) {
        rafRef.current = requestAnimationFrame(animate);
      } else {
        setValue(to);
        prevRef.current    = to;
        currentRef.current = to;
      }
    };
    rafRef.current = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafRef.current);
      // Parte do valor intermediário exibido, não do valor inicial da animação
      prevRef.current = currentRef.current;
    };
  }, [target, duration]);

  return value;
}
