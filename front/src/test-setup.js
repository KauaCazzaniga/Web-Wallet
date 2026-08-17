import '@testing-library/jest-dom';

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

// ResizeObserver não existe em jsdom — usado por Recharts.
// Precisa ser uma CLASSE de verdade: o ResponsiveContainer faz `new ResizeObserver(...)`,
// e um mock cuja implementação é arrow function estoura "is not a constructor".
global.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// scrollIntoView não existe em jsdom
Element.prototype.scrollIntoView = vi.fn();
