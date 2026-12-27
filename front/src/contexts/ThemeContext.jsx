/* eslint-disable react-refresh/only-export-components */
// Contexto: ThemeContext
// Responsabilidade: tema claro (padrão) ou escuro. As cores ficam em styles/tokens.

import React, { createContext, useLayoutEffect, useMemo, useState } from 'react';

export const ThemeContext = createContext({
  themeMode: 'light',
  isDark: false,
  toggleTheme: () => {},
  setThemeMode: () => {},
});

export function ThemeProvider({ children }) {
  const [themeMode, setThemeMode] = useState(() => {
    const savedTheme = localStorage.getItem('@WebWallet:theme');
    return savedTheme === 'dark' ? 'dark' : 'light';
  });

  // Antes da pintura: quem usa o escuro não pode ver um clarão branco ao abrir.
  useLayoutEffect(() => {
    localStorage.setItem('@WebWallet:theme', themeMode);
    // As cores vêm dos tokens (styles/EstiloGlobal), escolhidos por este atributo.
    document.documentElement.dataset.tema = themeMode === 'dark' ? 'escuro' : 'claro';
  }, [themeMode]);

  const value = useMemo(() => ({
    themeMode,
    setThemeMode,
    isDark: themeMode === 'dark',
    toggleTheme: () => setThemeMode((prev) => (prev === 'dark' ? 'light' : 'dark')),
  }), [themeMode]);

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}
