import '@testing-library/jest-dom';
import { configure } from '@testing-library/react';
import { vi } from 'vitest';

// O padrão de 1 s do findBy* estoura com a máquina ocupada, sem haver defeito na tela.
configure({ asyncUtilTimeout: 5000 });

// matchMedia não existe em jsdom — necessário para styled-components e media queries
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation((query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

// scrollIntoView não existe em jsdom
Element.prototype.scrollIntoView = vi.fn();
