// Módulo: motion/tokens
// Responsabilidade: fonte única de durações, curvas e molas do vocabulário de movimento.
//   Qualquer número de tempo/curva usado em animação sai daqui — foi a dispersão de
//   durações (0.35, 0.4, 0.25, 0.2, 0.15, 0.18, 0.22) que fazia a tela parecer amadora.
// Depende de: nada (constantes puras)

/** Durações em SEGUNDOS — formato esperado pelo Motion. */
export const DUR = Object.freeze({
  tap:  0.10, // resposta imediata a toque
  fast: 0.16, // hover, revelação de ações
  base: 0.26, // entrada de bloco, troca de estado
  slow: 0.42, // peças grandes (hero, painel inteiro)
});

/** Curvas em formato de array de bezier — formato esperado pelo Motion. */
export const EASE = Object.freeze({
  out:   [0.16, 1, 0.3, 1],
  inOut: [0.65, 0, 0.35, 1],
});

/**
 * Presets de mola. `type: 'spring'` já vem embutido para o preset poder ser espalhado
 * direto num `transition` sem cada call site lembrar de declará-lo.
 */
export const SPRING = Object.freeze({
  /** Resposta a gesto: rápida e seca. */
  press: Object.freeze({ type: 'spring', stiffness: 420, damping: 28 }),
  /** Progresso e barras: chega com peso, sem estourar. */
  soft:  Object.freeze({ type: 'spring', stiffness: 180, damping: 22 }),
});

/** Intervalo entre itens de uma entrada escalonada, em segundos. */
export const STAGGER = 0.055;

/** Deslocamento vertical padrão da entrada no viewport, em pixels. */
export const REVEAL_Y = 12;

/**
 * Espelho das durações em CSS — para hover e transições simples, que ficam em CSS
 * de propósito (não pagam custo de JS por frame).
 */
export const DUR_CSS = Object.freeze({
  tap:  '100ms',
  fast: '160ms',
  base: '260ms',
  slow: '420ms',
});

/** Espelho das curvas em CSS. */
export const EASE_CSS = Object.freeze({
  out:   'cubic-bezier(0.16, 1, 0.3, 1)',
  inOut: 'cubic-bezier(0.65, 0, 0.35, 1)',
  /** Passa um pouco do ponto e volta: resposta a gesto em peça pequena. Não usar em bloco de texto. */
  mola:  'cubic-bezier(0.34, 1.4, 0.64, 1)',
});

/**
 * Atraso de um item numa sequência escalonada.
 * @param {number} [indice] - posição do item (0 = primeiro, sem atraso)
 * @returns {number} atraso em segundos
 */
export const atraso = (indice = 0) => Math.max(0, Number(indice) || 0) * STAGGER;

/**
 * Transição de tempo fixo pronta para o Motion.
 * @param {number} [duracao] - segundos (use as chaves de `DUR`)
 * @param {number[]} [curva] - bezier (use as chaves de `EASE`)
 * @returns {{ duration: number, ease: number[] }}
 */
export const transicao = (duracao = DUR.base, curva = EASE.out) => ({ duration: duracao, ease: curva });
