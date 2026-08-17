// Testes: Reveal
// Domínio: fundação de movimento — acessibilidade da entrada de blocos.
// A regra coberta aqui não é "a animação tem N quadros" (frágil e não pega regressão real),
// e sim a garantia que importa: **o conteúdo nunca fica invisível**, independente de
// preferência de movimento ou de suporte a IntersectionObserver.
// Rodar: vitest run (npm run test em front/)

import { describe, it, expect, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import Reveal from './Reveal';
import { CONSULTA_MOVIMENTO_REDUZIDO } from './useReducedMotion';

const matchMediaOriginal = window.matchMedia;

/** Faz o sistema responder que o usuário pediu (ou não) movimento reduzido. */
function fingirPreferencia(reduzido) {
  window.matchMedia = (consulta) => ({
    matches: reduzido && consulta === CONSULTA_MOVIMENTO_REDUZIDO,
    media: consulta,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  });
}

afterEach(() => {
  window.matchMedia = matchMediaOriginal;
});

describe('Reveal — conteúdo nunca fica invisível', () => {
  it('renderiza o conteúdo visível quando não há IntersectionObserver', () => {
    // jsdom não implementa IntersectionObserver: sem gatilho de scroll, entra pronto.
    render(<Reveal><p>Patrimônio</p></Reveal>);
    expect(screen.getByText('Patrimônio')).toBeVisible();
  });

  it('com prefers-reduced-motion renderiza o conteúdo visível', () => {
    fingirPreferencia(true);
    render(<Reveal><p>Patrimônio</p></Reveal>);
    expect(screen.getByText('Patrimônio')).toBeVisible();
  });

  it('com prefers-reduced-motion não aplica deslocamento (corte seco)', () => {
    fingirPreferencia(true);
    const { container } = render(<Reveal><p>Patrimônio</p></Reveal>);
    const raiz = container.firstChild;
    expect(raiz).toHaveAttribute('data-reveal', 'estatico');
    expect(raiz.style.transform).toBe('');
  });

  it('escalonamento por índice não esconde o item', () => {
    fingirPreferencia(false);
    render(
      <>
        <Reveal index={0}><p>Primeiro</p></Reveal>
        <Reveal index={3}><p>Quarto</p></Reveal>
      </>,
    );
    expect(screen.getByText('Primeiro')).toBeVisible();
    expect(screen.getByText('Quarto')).toBeVisible();
  });
});

describe('Reveal — composição', () => {
  it('respeita a tag pedida em `as`', () => {
    fingirPreferencia(true);
    const { container } = render(<Reveal as="section"><p>Carteira</p></Reveal>);
    expect(container.firstChild.tagName).toBe('SECTION');
  });

  it('repassa className para o elemento raiz (permite styled(Reveal))', () => {
    fingirPreferencia(true);
    const { container } = render(<Reveal className="faixa"><p>Carteira</p></Reveal>);
    expect(container.firstChild).toHaveClass('faixa');
  });
});
