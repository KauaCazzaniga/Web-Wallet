// Componente: ModalShell
// Responsabilidade: casca comum dos modais da aba Investimentos — sobreposição, caixa,
//   título, fechar por Esc/clique fora e entrada **e saída** animadas. Antes os modais
//   simplesmente sumiam no corte, porque nada acompanhava a desmontagem.
// Depende de: motion/react (AnimatePresence), motion/tokens, motion/useReducedMotion

import React, { useEffect, useId } from 'react';
import styled from 'styled-components';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { DUR, EASE, SPRING } from '../../../motion/tokens';
import { useReducedMotion } from '../../../motion/useReducedMotion';

const Overlay = styled(motion.div)`
  position: fixed; inset: 0; z-index: 200;
  background: rgba(15, 23, 42, 0.72);
  display: flex; align-items: center; justify-content: center;
  padding: 1rem;
`;

const Box = styled(motion.div)`
  width: 100%; max-width: ${p => (p.$sm ? '380px' : '460px')};
  max-height: 90vh; overflow-y: auto;
  padding: 2rem; border-radius: 1rem;
  background: var(--dash-surface);
  border: 1px solid var(--dash-border);
  box-shadow: var(--dash-shadow);
  @media (max-width: 480px) { padding: 1.5rem; }
`;

const Head = styled.header`
  display: flex; justify-content: space-between; align-items: center;
  gap: 0.75rem; margin-bottom: 1.5rem;
  h3 { font-size: 1.1rem; font-weight: 700; color: var(--dash-heading); }
  button {
    background: none; border: none; cursor: pointer; padding: 0.25rem;
    border-radius: 0.3rem; color: var(--dash-muted);
    &:hover { color: var(--dash-heading); }
    &:focus-visible { outline: 2px solid var(--dash-primary); outline-offset: 2px; }
  }
`;

/**
 * Casca de modal.
 *
 * @param {boolean}  aberto
 * @param {string}   titulo
 * @param {Function} onFechar
 * @param {boolean}  [sm] - largura reduzida (confirmações e formulários de um campo)
 */
export default function ModalShell({ aberto, titulo, onFechar, sm = false, children }) {
  const reduzido = useReducedMotion();
  const idTitulo = useId();

  // Esc fecha: um modal que só fecha no X prende quem navega por teclado.
  useEffect(() => {
    if (!aberto) return undefined;
    const aoTeclar = (evento) => { if (evento.key === 'Escape') onFechar?.(); };
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [aberto, onFechar]);

  const entradaCaixa = reduzido
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 },
        transition: { duration: DUR.fast, ease: EASE.out } }
    : { initial: { opacity: 0, scale: 0.96, y: 8 }, animate: { opacity: 1, scale: 1, y: 0 },
        exit: { opacity: 0, scale: 0.97, y: 6, transition: { duration: DUR.fast, ease: EASE.out } },
        transition: SPRING.press };

  return (
    <AnimatePresence>
      {aberto && (
        <Overlay
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: DUR.fast, ease: EASE.out }}
          onMouseDown={(evento) => { if (evento.target === evento.currentTarget) onFechar?.(); }}
        >
          <Box
            $sm={sm}
            role="dialog"
            aria-modal="true"
            aria-labelledby={idTitulo}
            {...entradaCaixa}
          >
            <Head>
              <h3 id={idTitulo}>{titulo}</h3>
              <button type="button" onClick={onFechar} aria-label="Fechar">
                <X size={18} aria-hidden="true" />
              </button>
            </Head>
            {children}
          </Box>
        </Overlay>
      )}
    </AnimatePresence>
  );
}
