// Módulo: motion/ponteiro
// Responsabilidade: dizer ao CSS onde o ponteiro está dentro do elemento (`--x`, `--y`): ao tocar, para a
//   onda; ao mover sobre `[data-brilho]`, para a luz que segue o mouse. Um ouvinte para o app inteiro.
// Depende de: nada (DOM)

const marcar = (elemento, evento) => {
  const { left, top } = elemento.getBoundingClientRect();
  elemento.style.setProperty('--x', `${Math.round(evento.clientX - left)}px`);
  elemento.style.setProperty('--y', `${Math.round(evento.clientY - top)}px`);
};
const alvoDe = (evento, seletor) => evento.target?.closest?.(seletor);

/** @returns {() => void} desliga os ouvintes */
export function acompanharPonteiro(raiz = document) {
  let quadro = 0;
  const aoTocar = (e) => { const alvo = alvoDe(e, 'button, a'); if (alvo) marcar(alvo, e); };
  const aoMover = (e) => {
    if (e.pointerType === 'touch' || quadro) return;
    const alvo = alvoDe(e, '[data-brilho]');
    if (!alvo) return;
    quadro = requestAnimationFrame(() => { quadro = 0; marcar(alvo, e); });
  };
  raiz.addEventListener('pointerdown', aoTocar, { passive: true });
  raiz.addEventListener('pointermove', aoMover, { passive: true });
  return () => {
    cancelAnimationFrame(quadro);
    raiz.removeEventListener('pointerdown', aoTocar);
    raiz.removeEventListener('pointermove', aoMover);
  };
}
