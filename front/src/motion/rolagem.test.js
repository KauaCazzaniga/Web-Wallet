// Testes: motion/rolagem
// Domínio: movimento: a rolagem conduz a cena sem interceptar nada, com ou sem ViewTimeline no navegador.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { acompanharRolagem, animarNaRolagem, progressoDe } from './rolagem';

const TELA = 800;

describe('Quanto do trecho já passou', () => {
  it('cover vai do primeiro pixel que entra ao último que sai', () => {
    expect(progressoDe('cover', TELA, 400, TELA)).toBe(0);
    expect(progressoDe('cover', 200, 400, TELA)).toBe(0.5);
    expect(progressoDe('cover', -400, 400, TELA)).toBe(1);
  });
  it('entry termina quando o bloco entrou inteiro, mesmo que a página acabe ali', () => {
    expect(progressoDe('entry', 600, 400, TELA)).toBe(0.5);
    expect(progressoDe('entry', 400, 400, TELA)).toBe(1);
    expect(progressoDe('entry', 0, 2000, TELA)).toBe(1);
  });
  it('contain, na cena presa, começa no topo e termina quando ela se solta', () => {
    expect(progressoDe('contain', 0, 2400, TELA)).toBe(0);
    expect(progressoDe('contain', -800, 2400, TELA)).toBe(0.5);
    expect(progressoDe('contain', -1600, 2400, TELA)).toBe(1);
  });
  it('nunca passa dos limites, nem quando o bloco tem a altura exata da tela', () => {
    expect(progressoDe('cover', 5000, 400, TELA)).toBe(0);
    expect(progressoDe('contain', -9000, 2400, TELA)).toBe(1);
    expect([progressoDe('contain', 10, TELA, TELA), progressoDe('contain', -10, TELA, TELA)]).toEqual([0, 1]);
  });
});

describe('Sem ViewTimeline (Firefox e Safari antigos)', () => {
  let topo;
  let bloco;
  let animacao;
  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', (f) => { f(); return 0; });
    vi.stubGlobal('cancelAnimationFrame', () => {});
    vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(TELA);
    topo = TELA;
    bloco = document.createElement('div');
    bloco.getBoundingClientRect = () => ({ top: topo, height: 400 });
    animacao = { pause: vi.fn(), cancel: vi.fn(), currentTime: 0 };
    bloco.animate = vi.fn(() => animacao);
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
  const rolarAte = (y) => { topo = y; window.dispatchEvent(new Event('scroll')); };

  it('a animação fica parada e só anda com a rolagem, dentro do trecho pedido', () => {
    const desligar = animarNaRolagem(bloco, [{ opacity: 0 }, { opacity: 1 }], { de: 0.25, ate: 0.75 });
    expect(animacao.pause).toHaveBeenCalled();
    rolarAte(200);
    expect(animacao.currentTime).toBe(500);
    rolarAte(-400);
    expect(animacao.currentTime).toBe(1000);
    rolarAte(TELA);
    expect(animacao.currentTime).toBe(0);
    desligar();
  });

  it('desligar devolve o bloco ao CSS e tira o ouvinte da página', () => {
    const tirar = vi.spyOn(window, 'removeEventListener');
    animarNaRolagem(bloco, [{ opacity: 0 }, { opacity: 1 }])();
    expect(animacao.cancel).toHaveBeenCalled();
    expect(tirar.mock.calls.map(([nome]) => nome)).toEqual(['scroll', 'resize']);
  });

  it('usa um ouvinte de rolagem só, passivo, para todos os blocos, e não repete valor igual', () => {
    const por = vi.spyOn(window, 'addEventListener');
    const ouvir = vi.fn();
    const desligar = [acompanharRolagem(bloco, 'cover', ouvir), acompanharRolagem(bloco, 'entry', () => {})];
    const rolagens = por.mock.calls.filter(([nome]) => nome === 'scroll');
    expect(rolagens).toHaveLength(1);
    expect(rolagens[0][2]).toEqual({ passive: true });
    ouvir.mockClear();
    rolarAte(200); rolarAte(200);
    expect(ouvir.mock.calls).toEqual([[0.5]]);
    desligar.forEach((d) => d());
  });
});
