// Testes: as cores do e-mail são as da página inicial do site, em qualquer cor de casa (EC-14).
// Lê os arquivos do front de propósito: é o que impede as duas contas de se separarem.
import { describe, it, expect } from 'vitest';
import { coresDoEmail } from './coresDoEmail.js';
import { contraste } from './cor.js';
import { paletaPublica } from '../../../front/src/styles/paleta.js';
import { CORES_DA_CASA, MISTURA, NEUTROS, PUBLICO, TINTA } from '../../../front/src/styles/tokens.js';

const PRONTAS = CORES_DA_CASA.map((c) => c.cor).filter(Boolean);
const EXTREMAS = ['#000000', '#ffffff', '#808080', '#39ff14', '#ffff00', '#0000ff', '#7b0a20'];
const minusculas = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.toLowerCase()]));

describe('EC-14: o e-mail tem as cores do site', () => {
  it('sem cor da casa, são os beges com azul e rosa', () => {
    const { inicio, meio, fim, azul, rosa } = MISTURA.claro;
    const { fundo, superficie, linha, acao, acaoTexto } = PUBLICO.claro;
    const { titulo, texto, apagado } = NEUTROS.claro;
    expect(coresDoEmail(null)).toEqual(minusculas({
      fundo, superficie, linha, titulo, texto, apagado, acao, acaoTexto, tinta: TINTA.claro,
      misturaInicio: inicio, misturaMeio: meio, misturaFim: fim, tracoInicio: azul, tracoFim: rosa,
    }));
  });

  it.each([...PRONTAS, ...EXTREMAS])('com a casa em %s, são as mesmas da página inicial', (cor) => {
    const { tinta, ...cores } = coresDoEmail(cor);
    expect(tinta).toBe(TINTA.claro.toLowerCase());
    expect(paletaPublica(cor)).toMatchObject(cores);
  });

  it.each([null, ...PRONTAS, ...EXTREMAS])('com a casa em %s, tudo o que se lê tem contraste AA', (cor) => {
    const c = coresDoEmail(cor);
    const pares = [
      ...['fundo', 'superficie'].flatMap((base) => ['titulo', 'texto', 'apagado'].map((letra) => [c[letra], c[base]])),
      [c.acaoTexto, c.acao],
      ...['misturaInicio', 'misturaMeio', 'misturaFim'].map((base) => [c.tinta, c[base]]),
    ];
    pares.forEach(([letra, base]) => expect(contraste(letra, base)).toBeGreaterThanOrEqual(4.5));
  });

  it('o que não é cor vale como sem cor, e nunca chega ao HTML', () => {
    ['red', '"><script>', '#12345', 42, undefined].forEach((v) => expect(coresDoEmail(v)).toEqual(coresDoEmail(null)));
  });
});
