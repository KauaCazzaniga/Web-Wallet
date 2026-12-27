// Hook: useCinema
// Responsabilidade: ligar o movimento da página inicial a partir de atributos no HTML, sem estado por quadro.
//   `data-cena="faixa"`: o trecho de rolagem que conduz os filhos · `data-entra="nome"`: como o elemento chega ·
//   `data-conta="valor"`: número que conta até o final · `data-de`/`data-ate`: em que parte do trecho (0 a 1) ·
//   `data-mexe`: ganha `data-mexendo` por um instante, com o mouse ou o toque · `data-fundo`: recebe `--mx`/`--my` (-1 a 1) para a profundidade.
// Depende de: motion/rolagem, motion/useReducedMotion

import { useEffect, useLayoutEffect, useSyncExternalStore } from 'react';
import { acompanharRolagem, animarNaRolagem } from '../../motion/rolagem';
import { useReducedMotion } from '../../motion/useReducedMotion';

/** Abaixo disso (celular deitado) a cena presa não cabe: a página usa a versão em sequência. */
const TELA_ALTA = '(min-height: 540px)';
const assinar = (aoMudar) => {
  const consulta = window.matchMedia(TELA_ALTA);
  consulta.addEventListener?.('change', aoMudar);
  return () => consulta.removeEventListener?.('change', aoMudar);
};

/** @returns {{ anima: boolean, prende: boolean }} se a página se move, e se cabe a cena presa */
export function useMovimento() {
  const reduzido = useReducedMotion();
  const alta = useSyncExternalStore(assinar, () => window.matchMedia(TELA_ALTA).matches === true);
  const anima = !reduzido && typeof Element.prototype.animate === 'function';
  return { anima, prende: anima && alta };
}

const NO_LUGAR = { transform: 'none', opacity: 1 };
/** Os quadros de cada `data-entra`. O último é sempre o que o CSS já diz: sem animação, nada muda. */
const ENTRADAS = {
  sobe: [{ transform: 'translateY(56px)', opacity: 0 }, NO_LUGAR],
  /* Curto: no celular há um desenho logo abaixo. */
  responde: [{ transform: 'translateY(14px)', opacity: 0 }, NO_LUGAR],
  esquerda: [{ transform: 'translateX(-90px) rotate(-2deg)', opacity: 0 }, NO_LUGAR],
  direita: [{ transform: 'translateX(90px) rotate(2deg)', opacity: 0 }, NO_LUGAR],
  cresce: [{ transform: 'scale(0.2)', opacity: 0 }, NO_LUGAR],
  acende: [{ opacity: 0.25 }, { opacity: 1 }],
  risca: [{ transform: 'scaleX(0)' }, { transform: 'none' }],
  brota: [{ transform: 'scaleY(0)' }, { transform: 'none' }],
  imprime: [{ transform: 'translateY(-101%)' }, { transform: 'none' }],
  /* Encosta um no outro: cada lado vem de fora. */
  encosta: [{ transform: 'translateX(-110%)' }, { transform: 'none' }],
  encostaVolta: [{ transform: 'translateX(110%)' }, { transform: 'none' }],
  nasce: [{ transform: 'translateY(150%)' }, { transform: 'none' }],
  /* Os três pontos de quem está respondendo: aparecem, pulam e somem. */
  digita: [
    { transform: 'none', opacity: 0 }, { transform: 'none', opacity: 1, offset: 0.2 }, { transform: 'translateY(-9px)', opacity: 1, offset: 0.45 },
    { transform: 'none', opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 0 },
  ],
};

/** Um formatador só: `fmtCurrency` cria outro a cada chamada, e aqui são várias por quadro. */
const REAIS = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const numero = (texto, padrao) => (texto === undefined ? padrao : Number(texto));

/** Liga tudo o que estiver marcado dentro de `raiz`. */
export function useCinema(raiz, { anima, prende }) {
  // Antes da pintura: nenhum bloco aparece no lugar final para depois saltar.
  useLayoutEffect(() => {
    if (!anima) return undefined;
    const desligar = [];
    raiz.current.querySelectorAll('[data-entra], [data-conta]').forEach((alvo) => {
      const assunto = alvo.closest('[data-cena]');
      const faixa = assunto.dataset.cena;
      const [de, ate] = [numero(alvo.dataset.de, 0.06), numero(alvo.dataset.ate, 0.32)];
      if (alvo.dataset.entra) {
        desligar.push(animarNaRolagem(alvo, ENTRADAS[alvo.dataset.entra], { assunto, faixa, de, ate, easing: 'ease-out' }));
        return;
      }
      const final = Number(alvo.dataset.conta);
      const texto = alvo.firstChild;
      desligar.push(acompanharRolagem(assunto, faixa, (p) => {
        const parte = Math.min(1, Math.max(0, (p - de) / (ate - de)));
        const valor = REAIS.format(parte === 1 ? final : final * parte);
        if (texto.data !== valor) texto.data = valor;
      }), () => { texto.data = REAIS.format(final); });
    });
    return () => desligar.forEach((d) => d());
  }, [raiz, anima, prende]); // a cena presa troca o conteúdo da abertura

  useEffect(() => {
    if (!anima) return undefined;
    const pagina = raiz.current;
    const prazos = new Map();
    /** Uma vez por gesto, até o fim: sair no meio não corta o movimento. */
    const mexer = (evento) => {
      const alvo = evento.target.closest?.('[data-mexe]');
      if (!alvo || prazos.has(alvo) || (evento.type === 'pointerover' && (evento.pointerType !== 'mouse' || alvo.contains(evento.relatedTarget)))) return;
      alvo.dataset.mexendo = '';
      prazos.set(alvo, setTimeout(() => { delete alvo.dataset.mexendo; prazos.delete(alvo); }, 1100));
    };
    let quadro = 0;
    let inclinado = null;
    const inclinar = (evento) => {
      if (evento.pointerType !== 'mouse' || quadro) return;
      const alvo = evento.target.closest?.('[data-fundo]');
      if (inclinado && inclinado !== alvo) ['--mx', '--my'].forEach((v) => inclinado.style.setProperty(v, '0'));
      inclinado = alvo;
      if (!alvo) return;
      quadro = requestAnimationFrame(() => {
        quadro = 0;
        const { left, top, width, height } = alvo.getBoundingClientRect();
        alvo.style.setProperty('--mx', (((evento.clientX - left) / width) * 2 - 1).toFixed(3));
        alvo.style.setProperty('--my', (((evento.clientY - top) / height) * 2 - 1).toFixed(3));
      });
    };
    pagina.addEventListener('pointerover', mexer, { passive: true });
    pagina.addEventListener('pointerdown', mexer, { passive: true });
    pagina.addEventListener('pointermove', inclinar, { passive: true });
    return () => {
      prazos.forEach(clearTimeout);
      cancelAnimationFrame(quadro);
      pagina.removeEventListener('pointerover', mexer);
      pagina.removeEventListener('pointerdown', mexer);
      pagina.removeEventListener('pointermove', inclinar);
    };
  }, [raiz, anima]);
}
