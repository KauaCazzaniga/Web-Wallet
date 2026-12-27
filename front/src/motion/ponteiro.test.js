// A onda nasce onde a pessoa tocou, e só elementos que pedem recebem a luz do mouse.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { acompanharPonteiro } from './ponteiro';

const evento = (tipo, x, y, extra = {}) => Object.assign(new Event(tipo, { bubbles: true }), { clientX: x, clientY: y, ...extra });
let desligar;
const montar = (html) => {
  document.body.innerHTML = html;
  for (const e of document.querySelectorAll('button, a')) e.getBoundingClientRect = () => ({ left: 100, top: 50 });
  vi.stubGlobal('requestAnimationFrame', (f) => { f(); return 0; });
  desligar = acompanharPonteiro();
};
afterEach(() => { desligar?.(); vi.unstubAllGlobals(); document.body.innerHTML = ''; });

describe('posição do ponteiro', () => {
  it('ao tocar no ícone de um botão, marca o ponto dentro do botão', () => {
    montar('<button><svg></svg></button>');
    document.querySelector('svg').dispatchEvent(evento('pointerdown', 130, 62));
    const { style } = document.querySelector('button');
    expect([style.getPropertyValue('--x'), style.getPropertyValue('--y')]).toEqual(['30px', '12px']);
  });
  it('mover o mouse só marca quem pede a luz', () => {
    montar('<a id="sim" data-brilho></a><a id="nao"></a>');
    for (const e of document.querySelectorAll('a')) e.dispatchEvent(evento('pointermove', 110, 60));
    expect(document.getElementById('sim').style.getPropertyValue('--x')).toBe('10px');
    expect(document.getElementById('nao').style.getPropertyValue('--x')).toBe('');
  });
  it('dedo arrastando a tela não acende blocos', () => {
    montar('<a data-brilho></a>');
    document.querySelector('a').dispatchEvent(evento('pointermove', 110, 60, { pointerType: 'touch' }));
    expect(document.querySelector('a').style.getPropertyValue('--x')).toBe('');
  });
  it('depois de desligado, não marca mais nada', () => {
    montar('<button></button>');
    desligar();
    document.querySelector('button').dispatchEvent(evento('pointerdown', 130, 62));
    expect(document.querySelector('button').style.getPropertyValue('--x')).toBe('');
  });
});
