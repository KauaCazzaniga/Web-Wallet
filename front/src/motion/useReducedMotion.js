// Hook: useReducedMotion
// Responsabilidade: ler `prefers-reduced-motion` do sistema e reagir a mudanças em tempo real.
//   Movimento vestibular incomoda gente de verdade — com a preferência ligada, todo
//   deslocamento e toda mola viram corte seco, mantendo só troca de opacidade.
// Depende de: react

import { useSyncExternalStore } from 'react';

/** Media query única do projeto para movimento reduzido. */
export const CONSULTA_MOVIMENTO_REDUZIDO = '(prefers-reduced-motion: reduce)';

/**
 * Leitura síncrona da preferência. Fora do hook para poder ser usada em inicialização
 * preguiçosa de estado e em código não-React.
 * @returns {boolean}
 */
export function prefereMovimentoReduzido() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return window.matchMedia(CONSULTA_MOVIMENTO_REDUZIDO).matches === true;
  } catch {
    // Ambiente sem suporte a matchMedia não é motivo para quebrar a tela.
    return false;
  }
}

/**
 * Assina mudanças da preferência. Formato de `useSyncExternalStore`: o sistema operacional
 * é a fonte da verdade, e não um estado React sincronizado por efeito.
 * @param {Function} aoMudar
 * @returns {Function} cancelamento da assinatura
 */
function assinarPreferencia(aoMudar) {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {};

  let consulta;
  try {
    consulta = window.matchMedia(CONSULTA_MOVIMENTO_REDUZIDO);
  } catch {
    return () => {};
  }

  if (typeof consulta.addEventListener === 'function') {
    consulta.addEventListener('change', aoMudar);
    return () => consulta.removeEventListener('change', aoMudar);
  }
  // Safari antigo só tem a API depreciada.
  if (typeof consulta.addListener === 'function') {
    consulta.addListener(aoMudar);
    return () => consulta.removeListener(aoMudar);
  }
  return () => {};
}

/** Sem DOM (SSR/testes de nó) não há preferência a respeitar. */
const semPreferencia = () => false;

/**
 * Preferência de movimento reduzido do sistema, reativa.
 * @returns {boolean} true quando o usuário pediu menos movimento
 */
export function useReducedMotion() {
  return useSyncExternalStore(assinarPreferencia, prefereMovimentoReduzido, semPreferencia);
}
