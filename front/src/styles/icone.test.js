// Testes: o ícone do Waltrix na aba, no iPhone e no Android
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { iconeDaAba } from './icone';
import { paletaDaCasa } from './paleta';

/** O Vitest roda em `front/`. */
const ler = (arquivo) => readFileSync(arquivo);
/** Largura e altura ficam sempre no mesmo lugar de um PNG. */
const tamanho = (arquivo) => { const png = ler(arquivo); return [png.toString('latin1', 1, 4), png.readUInt32BE(16), png.readUInt32BE(20)]; };

describe('ícone da aba', () => {
  it('sem cor da casa é o arquivo publicado', () => {
    expect(iconeDaAba()).toBe(ler('public/favicon.svg').toString().trim());
    expect(iconeDaAba(null)).toBe(iconeDaAba());
  });
  it('com a cor da casa, são os dois tons dela, e o azul e o rosa somem (EC-14)', () => {
    const paleta = paletaDaCasa('#5fb283');
    const svg = iconeDaAba(paleta);
    for (const { pessoas } of [paleta.claro, paleta.escuro]) {
      expect(svg).toContain(pessoas.claro.forte);
      expect(svg).toContain(pessoas.escuro.forte);
    }
    expect(svg).not.toMatch(/#4A97DE|#EC6A95/);
  });
});

describe('ícone do app instalado', () => {
  it.each([['apple-touch-icon', 180], ['icon-192', 192], ['icon-512', 512], ['icon-maskable-512', 512]])('%s é um PNG de %i px', (nome, lado) => {
    expect(tamanho(`public/${nome}.png`)).toEqual(['PNG', lado, lado]);
  });
  it('o site indica o do iPhone, e o manifesto os do Android', () => {
    expect(ler('index.html').toString()).toContain('<link rel="apple-touch-icon" href="/apple-touch-icon.png" />');
    const manifesto = ler('vite.config.js').toString();
    for (const nome of ['icon-192', 'icon-512', 'icon-maskable-512']) expect(manifesto).toContain(`'/${nome}.png'`);
  });
});
