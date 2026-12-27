// Módulo: motion/rolagem
// Responsabilidade: animação conduzida pela rolagem nativa. Os mesmos quadros servem aos dois caminhos: onde há
//   ViewTimeline, o navegador anima sozinho; onde não há, um único requestAnimationFrame posiciona as animações.
// Depende de: nada (DOM)
//
// Nada aqui intercepta a roda ou o toque. Se algo falhar, nenhuma animação é criada e o conteúdo fica como está no CSS.

const limitar = (v) => Math.min(1, Math.max(0, v));

/**
 * Quanto do trecho já passou, com os mesmos nomes de faixa do CSS.
 * - `cover`: do primeiro pixel que entra ao último que sai · `entry`: só a entrada
 * - `contain`: inteiro na tela ou, se for mais alto do que ela, enquanto a ocupa toda (a cena presa)
 * @param {'cover'|'entry'|'contain'} faixa
 * @param {number} topo - distância do topo do elemento ao topo da tela
 * @param {number} altura - altura do elemento
 * @param {number} tela - altura da tela
 * @returns {number} 0 a 1
 */
export const progressoDe = (faixa, topo, altura, tela) => {
  const encaixe = [tela - altura, 0].sort((a, b) => b - a);
  const [inicio, fim] = { cover: [tela, -altura], entry: [tela, encaixe[0]], contain: encaixe }[faixa];
  return inicio === fim ? Number(topo <= fim) : limitar((inicio - topo) / (inicio - fim));
};

const cenas = new Set(); // { elemento, faixa, ouvintes, ultimo }
let quadro = 0;

const pintar = () => {
  quadro = 0;
  const tela = document.documentElement.clientHeight;
  // Primeiro todas as leituras, depois as escritas: intercalar forçaria o navegador a recalcular a cada uma.
  const lidas = [...cenas].map((c) => {
    const { top, height } = c.elemento.getBoundingClientRect();
    return [c, progressoDe(c.faixa, top, height, tela)];
  });
  for (const [cena, p] of lidas) {
    if (p === cena.ultimo) continue; // parada ou fora da tela: nada a fazer
    cena.ultimo = p;
    cena.ouvintes.forEach((ouvir) => ouvir(p));
  }
};
const pedir = () => { quadro ||= requestAnimationFrame(pintar); };

/**
 * Chama `ouvir(progresso)` a cada quadro em que o progresso do elemento muda. Um ouvinte de rolagem para todos.
 * @returns {() => void} desliga
 */
export function acompanharRolagem(elemento, faixa, ouvir) {
  const existente = [...cenas].find((c) => c.elemento === elemento && c.faixa === faixa);
  const cena = existente || { elemento, faixa, ouvintes: new Set() };
  if (!existente) cenas.add(cena);
  if (cenas.size === 1 && !existente) {
    window.addEventListener('scroll', pedir, { passive: true });
    window.addEventListener('resize', pedir, { passive: true });
  }
  cena.ouvintes.add(ouvir);
  cena.ultimo = undefined;
  pedir();
  return () => {
    cena.ouvintes.delete(ouvir);
    if (!cena.ouvintes.size) cenas.delete(cena);
    if (cenas.size) return;
    window.removeEventListener('scroll', pedir);
    window.removeEventListener('resize', pedir);
    cancelAnimationFrame(quadro);
    quadro = 0;
  };
}

/** Sem isto, o navegador desconta o `scroll-padding` da página e a cena começa adiantada. */
const SEM_MARGEM = '0px';
const linhas = new WeakMap(); // assunto → ViewTimeline, uma só para todos os que ele conduz
/** Sem `rangeStart`, a linha do tempo existe mas ignora o trecho: melhor o caminho próprio. */
const temLinhaDoTempo = () => typeof window.ViewTimeline === 'function' && 'rangeStart' in window.Animation.prototype;

/**
 * Conduz `alvo` pelos `quadros` conforme `assunto` atravessa a tela. Só `transform` e `opacity`.
 * `assunto` não pode ser um elemento que se move: o caminho sem ViewTimeline mede a posição dele na tela.
 * @param {Element} alvo
 * @param {Keyframe[]} quadros
 * @param {{ assunto?: Element, faixa?: string, de?: number, ate?: number, easing?: string }} [opcoes] - trecho de 0 a 1
 * @returns {() => void} desliga e devolve o elemento ao que o CSS diz
 */
export function animarNaRolagem(alvo, quadros, { assunto = alvo, faixa = 'cover', de = 0, ate = 1, easing = 'linear' } = {}) {
  if (temLinhaDoTempo()) {
    if (!linhas.has(assunto)) linhas.set(assunto, new window.ViewTimeline({ subject: assunto, axis: 'block', inset: SEM_MARGEM }));
    const animacao = alvo.animate(quadros, {
      fill: 'both', easing, timeline: linhas.get(assunto),
      rangeStart: `${faixa} ${de * 100}%`, rangeEnd: `${faixa} ${ate * 100}%`,
    });
    return () => animacao.cancel();
  }
  const animacao = alvo.animate(quadros, { duration: 1000, fill: 'both', easing });
  animacao.pause();
  const parar = acompanharRolagem(assunto, faixa, (p) => { animacao.currentTime = limitar((p - de) / (ate - de)) * 1000; });
  return () => { parar(); animacao.cancel(); };
}
