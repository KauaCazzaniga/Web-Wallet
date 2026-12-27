// A marca do Segmento desliza da opção anterior até a nova, e só quando a pessoa aceita movimento.
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { useDeslizar } from './useDeslizar';

const POSICAO = { a: 0, b: 80 };
function Opcoes({ valor }) {
  const marca = useDeslizar(valor);
  return ['a', 'b'].map((o) => <button key={o} type="button" name={o}>{o === valor && <i ref={marca} />}</button>);
}
const medir = (nome, valorDe) => vi.spyOn(HTMLElement.prototype, nome, 'get').mockImplementation(valorDe);

describe('useDeslizar', () => {
  const animar = vi.fn();
  beforeEach(() => {
    medir('offsetLeft', function posicao() { return POSICAO[this.name] ?? 0; });
    medir('offsetTop', () => 0);
    medir('offsetWidth', function largura() { return this.name === 'b' ? 40 : 80; });
    HTMLElement.prototype.animate = animar;
  });
  afterEach(() => { vi.restoreAllMocks(); animar.mockReset(); delete HTMLElement.prototype.animate; });

  it('ao abrir, a marca já está no lugar', () => {
    render(<Opcoes valor="a" />);
    expect(animar).not.toHaveBeenCalled();
  });
  it('ao trocar, parte do lugar e da largura da opção anterior', () => {
    const { rerender } = render(<Opcoes valor="a" />);
    rerender(<Opcoes valor="b" />);
    expect(animar.mock.calls[0][0][0]).toEqual({ transform: 'translate(-80px, 0px) scaleX(2)' });
  });
  it('com movimento reduzido, só troca de lugar', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((media) => ({ matches: true, media, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
    const { rerender } = render(<Opcoes valor="a" />);
    rerender(<Opcoes valor="b" />);
    expect(animar).not.toHaveBeenCalled();
  });
});
