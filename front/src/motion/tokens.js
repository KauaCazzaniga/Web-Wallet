// Módulo: motion/tokens
// Responsabilidade: fonte única de durações e curvas do vocabulário de movimento.
//   Qualquer número de tempo/curva usado em animação sai daqui — foi a dispersão de
//   durações (0.35, 0.4, 0.25, 0.2, 0.15, 0.18, 0.22) que fazia a tela parecer amadora.
// Depende de: nada (constantes puras)

/** Durações em SEGUNDOS, para o movimento feito em JavaScript (useDeslizar). */
export const DUR = Object.freeze({
  tap:  0.10, // resposta imediata a toque
  fast: 0.16, // hover, revelação de ações
  base: 0.26, // entrada de bloco, troca de estado
  slow: 0.42, // peças grandes (hero, painel inteiro)
});

/** As mesmas durações em CSS, onde fica quase todo o movimento. */
export const DUR_CSS = Object.freeze({
  tap:  '100ms',
  fast: '160ms',
  base: '260ms',
  slow: '420ms',
});

/** Curvas em CSS. */
export const EASE_CSS = Object.freeze({
  out:   'cubic-bezier(0.16, 1, 0.3, 1)',
  inOut: 'cubic-bezier(0.65, 0, 0.35, 1)',
  /** Passa um pouco do ponto e volta: resposta a gesto em peça pequena. Não usar em bloco de texto. */
  mola:  'cubic-bezier(0.34, 1.4, 0.64, 1)',
});
