// Testes: cor só existe em styles/ (EC-14). Uma cor escrita em uma tela não acompanharia a cor da casa.

import { describe, expect, it } from 'vitest';

const FONTES = import.meta.glob(['../**/*.{js,jsx}', '!../**/*.test.{js,jsx}', '!../styles/**', '!../testes/**', '!../test-setup.js'], { query: '?raw', import: 'default', eager: true });
const COR = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch)\(|(?:color|background|fill|stroke|border)[a-z-]*['"]?\s*[:=]\s*['"]?(?:white|black|red|green|blue|pink|gray|grey)\b/i;
/** Não aparecem como cor na tela: o exemplo escrito na mensagem de erro e o recorte do cupom, que é máscara. */
const NAO_SAO_COR = [['PainelDeCor.jsx', 'como #5aa5dc.'], ['MesNoPapel.jsx', '--picote:']];

describe('cor só em styles/', () => {
  it('nenhuma tela ou componente escreve uma cor', () => {
    expect(Object.keys(FONTES).length).toBeGreaterThan(80);
    const achadas = Object.entries(FONTES).flatMap(([arquivo, texto]) => texto.split('\n')
      .filter((linha) => COR.test(linha.replace(/\/\/.*|\/?\*.*/, '')) && !NAO_SAO_COR.some(([a, t]) => arquivo.endsWith(a) && linha.includes(t)))
      .map((linha) => `${arquivo}: ${linha.trim().slice(0, 120)}`));
    expect(achadas).toEqual([]);
  });
});
