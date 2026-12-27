// Contraste AA dos tokens, nos dois jeitos e nos dois temas: 4,5:1 para texto e 3:1 para contorno de
// controle e marca de gráfico.
import { describe, it, expect } from 'vitest';
import { JEITOS, MISTURA, NEUTROS, PESSOAS, PUBLICO, TINTA } from './tokens';

const luminancia = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contraste = (a, b) => {
  const [claro, escuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (claro + 0.05) / (escuro + 0.05);
};

const combinacoes = ['claro', 'escuro'].flatMap((tema) => ['azul', 'rosa'].map((jeito) => [tema, jeito]));

describe.each(combinacoes)('tokens — tema %s, jeito %s', (tema, jeito) => {
  const n = { ...NEUTROS[tema], ...JEITOS[jeito][tema] };
  const j = JEITOS[jeito][tema];
  const pares = [
    ...['titulo', 'texto', 'apagado', 'positivo', 'negativo'].flatMap((cor) => [
      [cor, 'fundo', n[cor], j.fundo], [cor, 'superficie', n[cor], n.superficie],
    ]),
    ['texto', 'trilho', n.texto, n.trilho], ['apagado', 'trilho', n.apagado, n.trilho],
    ['titulo', 'casa', n.titulo, n.casa],
    ['acao', 'fundo', j.acao, j.fundo], ['acao', 'superficie', j.acao, n.superficie],
    ['acao', 'acaoSuave', j.acao, j.acaoSuave], ['acaoTexto', 'acao', j.acaoTexto, j.acao],
    ['fundo', 'titulo', j.fundo, n.titulo], // aviso, em cores trocadas
    ['apagado', 'acaoSuave', n.apagado, j.acaoSuave], ['negativo', 'acaoSuave', n.negativo, j.acaoSuave], // linha acesa
  ];
  it.each(pares)('texto %s sobre %s tem 4,5:1', (_cor, _base, cor, base) => {
    expect(contraste(cor, base)).toBeGreaterThanOrEqual(4.5);
  });
  it('contorno de controle tem 3:1 sobre o fundo e a superfície', () => {
    expect(contraste(n.contorno, j.fundo)).toBeGreaterThanOrEqual(3);
    expect(contraste(n.contorno, n.superficie)).toBeGreaterThanOrEqual(3);
  });
});

describe.each(['claro', 'escuro'])('tons das pessoas — tema %s', (tema) => {
  it.each(Object.entries(PESSOAS[tema]))('%s: todo texto que vai sobre ele tem 4,5:1, e a marca fina, 3:1', (_tom, p) => {
    const n = NEUTROS[tema];
    for (const [cor, base] of [[TINTA[tema], p.vivo], [n.titulo, p.suave], [n.negativo, p.suave], [n.titulo, p.fundo], [n.texto, p.fundo], [n.apagado, p.fundo], [n.negativo, p.fundo], [p.texto, p.fundo]]) {
      expect(contraste(cor, base)).toBeGreaterThanOrEqual(4.5);
    }
    for (const base of [n.superficie, JEITOS.rosa[tema].superficie ?? n.superficie]) expect(contraste(p.forte, base)).toBeGreaterThanOrEqual(3);
  });
});

/** Matiz em graus; null quando a cor é quase neutra. */
const matiz = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [maior, menor] = [Math.max(r, g, b), Math.min(r, g, b)];
  const croma = maior - menor;
  if (croma < 0.06) return null;
  const setor = maior === r ? ((g - b) / croma) % 6 : maior === g ? (b - r) / croma + 2 : (r - g) / croma + 4;
  return (setor * 60 + 360) % 360;
};

describe('beges da página pública', () => {
  const p = { ...NEUTROS.claro, ...PUBLICO.claro };
  const bases = ['fundo', 'superficie', 'areia', 'trilho'];
  it.each(bases)('todo texto tem 4,5:1 sobre %s, e o contorno, 3:1', (base) => {
    for (const cor of [p.titulo, p.texto, p.apagado, p.acao, PESSOAS.claro.azul.texto, PESSOAS.claro.rosa.texto]) {
      expect(contraste(cor, p[base])).toBeGreaterThanOrEqual(4.5);
    }
    expect(contraste(p.contorno, p[base])).toBeGreaterThanOrEqual(3);
  });
  it('o texto do botão tem 4,5:1, e os valores passam sobre a cor de cada pessoa', () => {
    expect(contraste(p.acaoTexto, p.acao)).toBeGreaterThanOrEqual(4.5);
    for (const tom of ['azul', 'rosa']) {
      expect(contraste(p.texto, PESSOAS.claro[tom].vivo)).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('nenhum bege puxa para o amarelo', () => {
    const beges = [...bases, 'linha', 'contorno'].map((nome) => p[nome]);
    for (const [r, g, b] of beges.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)))) {
      // Matiz abaixo de 35 graus: o verde fica mais perto do azul do que do vermelho, ou no meio.
      expect((60 * (g - b)) / (r - b)).toBeLessThan(35);
    }
  });
});

describe.each(['claro', 'escuro'])('mistura — tema %s', (tema) => {
  const m = MISTURA[tema];
  it.each(['inicio', 'meio', 'fim'])('o texto tem 4,5:1 em todo o preenchimento (%s)', (ponto) => {
    expect(contraste(TINTA[tema], m[ponto])).toBeGreaterThanOrEqual(4.5);
  });
  it.each(['azul', 'rosa'])('o traço fino %s tem 3:1 sobre a página e a superfície', (metade) => {
    for (const base of [NEUTROS[tema].superficie, JEITOS.azul[tema].fundo, JEITOS.rosa[tema].fundo]) {
      expect(contraste(m[metade], base)).toBeGreaterThanOrEqual(3);
    }
  });
  it('nenhuma cor do sistema é roxa', () => {
    const cores = [NEUTROS[tema], MISTURA[tema], JEITOS.azul[tema], JEITOS.rosa[tema], ...Object.values(PESSOAS[tema])]
      .flatMap((grupo) => Object.values(grupo)).filter((cor) => cor.startsWith('#'));
    expect(cores.filter((cor) => { const h = matiz(cor); return h !== null && h > 240 && h < 325; })).toEqual([]);
  });
});
