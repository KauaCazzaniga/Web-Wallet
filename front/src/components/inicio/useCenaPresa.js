// Hook: useCenaPresa
// Responsabilidade: a cena da abertura: a câmera chega perto da mesa, as peças saem, os pires viram os dois círculos e
//   as contas de cada um se juntam neles. Tudo em partes (0 a 1) da rolagem em que a tela fica presa.
// Depende de: motion/rolagem

import { useLayoutEffect } from 'react';
import { acompanharRolagem, animarNaRolagem } from '../../motion/rolagem';

/** Para onde vai cada peça quando a câmera chega perto: fora do quadro, cada uma para o seu lado. */
const SAIDAS = { azul: [-190, -120, -70], rosa: [170, 130, 80], chaves: [-60, -420, -60], vaso: [190, 70, 40], pao: [-210, 150, -50] };
/** Lugar de pouso de cada conta: o crescente de quem pagou ou o encontro, em partes do disco. */
const POUSO = { ana: -0.5, casa: 0, beto: 0.5 };

/** Os quadros da cena. As medidas vêm do CSS; por isso ela é refeita quando a largura muda. */
function montarCena(trilha) {
  const tela = trilha.firstElementChild;
  const achar = (s) => tela.querySelector(s);
  const ligadas = [];
  const na = (alvo, quadros, de, ate, easing = 'ease-in-out') => ligadas.push(animarNaRolagem(alvo, quadros, { assunto: trilha, faixa: 'contain', de, ate, easing }));

  na(achar('[data-camera]'), [{ transform: 'translate(var(--cx), var(--cy))' }, { transform: 'translate(0px, var(--fy))' }], 0.02, 0.36);
  na(achar('[data-texto]'), [{ transform: 'none', opacity: 1 }, { transform: 'translateY(-70px)', opacity: 0 }], 0.03, 0.2, 'ease-in');
  na(achar('[data-tampo]'), [{ transform: 'none' }, { transform: 'scale(2.6)' }], 0.02, 0.5);
  na(achar('[data-luz]'), [{ transform: 'skewX(-24deg) rotate(12deg)', opacity: 0.42 }, { transform: 'translateX(90%) skewX(-34deg) rotate(16deg)', opacity: 0 }], 0, 0.5, 'linear');
  Object.entries(SAIDAS).forEach(([nome, [x, y, giro]]) => {
    na(achar(`[data-peca="${nome}"]`), [
      { transform: getComputedStyle(achar(`[data-peca="${nome}"]`)).transform, opacity: 1 },
      { transform: `translate(-50%, -50%) translate(${x}%, ${y}%) rotate(${giro}deg) scale(1.5)`, opacity: 0 },
    ], 0.05, 0.27, 'ease-in');
  });
  // A conta de luz da abertura é a primeira a entrar na soma.
  const luz = achar('[data-peca="conta"]');
  na(luz, [
    { transform: 'translate(-50%, -50%) rotate(9deg)', opacity: 1 },
    { transform: 'translate(-168%, 28%) rotate(-3deg) scale(0.8)', opacity: 1, offset: 0.7 },
    { transform: 'translate(-168%, 28%) scale(0.2)', opacity: 0 },
  ], 0.06, 0.42);

  // Os pires crescem até o tamanho final e se alinham.
  const pires = achar('[data-pires]');
  const inicio = (tela.querySelector('[data-tampo]').offsetWidth * 316) / 980 / pires.firstElementChild.offsetWidth;
  na(pires, [{ transform: `scale(${inicio})` }, { transform: 'scale(1)' }], 0.08, 0.44);
  pires.querySelectorAll('[data-disco]').forEach((disco) => {
    const f = Number(disco.dataset.disco);
    na(disco, [{ transform: `translate(${-32.9 * f}%, ${-13.3 * f}%)` }, { transform: `translate(${-12.5 * f}%, 0%)` }], 0.08, 0.44);
  });
  pires.querySelectorAll('.traco').forEach((t) => na(t, [{ opacity: 0 }, { opacity: 1 }], 0.4, 0.5));

  tela.querySelectorAll('[data-conto]').forEach((conto, i) => {
    const lado = { ana: -1, beto: 1 }[conto.dataset.conto] ?? (i % 2 ? 1 : -1); // cada um põe as suas
    const x = POUSO[conto.dataset.conto];
    const y = ((i % 3) - 1) * 0.2;
    const fora = `translate(-50%, -50%) translate(calc(${lado} * (50vw + 100%)), ${(i % 3) * 14 - 22}svh) rotate(${lado * 24}deg)`;
    const pouso = `translate(-50%, -50%) translate(calc(var(--disco) * ${x}), calc(var(--disco) * ${y})) rotate(${lado * -5}deg)`;
    na(conto, [
      { transform: fora, opacity: 1 }, { transform: pouso, opacity: 1, offset: 0.55 }, { transform: pouso, opacity: 1, offset: 0.75 },
      { transform: `${pouso} scale(0.25)`, opacity: 0 },
    ], 0.14 + i * 0.045, 0.5 + i * 0.045);
  });
  tela.querySelectorAll('[data-parte]').forEach((parte) => na(parte, [{ opacity: 0 }, { opacity: 1 }], 0.46, 0.58));
  na(achar('h2'), [{ transform: 'translateY(40px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 0.3, 0.46, 'ease-out');
  na(achar('[data-legenda]'), [{ transform: 'translateY(30px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 0.62, 0.76, 'ease-out');

  // O que saiu de cena não recebe foco nem clique.
  const texto = achar('[data-texto]');
  ligadas.push(acompanharRolagem(trilha, 'contain', (p) => { if (texto.inert !== p > 0.17) texto.inert = p > 0.17; }), () => { texto.inert = false; });
  return () => ligadas.forEach((d) => d());
}

/** Liga a cena enquanto `prende`, e a refaz quando a largura muda. */
export function useCenaPresa(trilha, prende) {
  useLayoutEffect(() => {
    if (!prende) return undefined;
    let desligar = montarCena(trilha.current);
    let largura = window.innerWidth;
    // Só a largura: no celular, a altura muda a cada vez que a barra do navegador some.
    const refazer = () => {
      if (window.innerWidth === largura) return;
      largura = window.innerWidth;
      desligar();
      desligar = montarCena(trilha.current);
    };
    window.addEventListener('resize', refazer, { passive: true });
    return () => { window.removeEventListener('resize', refazer); desligar(); };
  }, [trilha, prende]);
}
