// Util: cor
// Responsabilidade: contas de cor puras: ler e escrever #rrggbb, OKLCH e contraste WCAG. Gêmea de
//   front/src/utils/cor.js, sem o HSL do painel de escolha: as duas mudam juntas (há teste em coresDoEmail.test.js).
// Depende de: nada

'use strict';

const HEX = /^#[0-9a-f]{6}$/;

/**
 * Única porta de entrada de uma cor vinda de fora (servidor, aparelho, teclado): o que não for exatamente
 * seis dígitos vira null, então nada além de uma cor chega ao CSS.
 * @param {unknown} valor - com ou sem `#`, com espaços em volta
 * @returns {string|null} `#rrggbb` em minúsculas
 */
const normalizarCor = (valor) => {
  if (typeof valor !== 'string') return null;
  const texto = valor.trim().toLowerCase();
  const cor = texto.startsWith('#') ? texto : `#${texto}`;
  return HEX.test(cor) ? cor : null;
};

const limitar = (v, min, max) => Math.min(max, Math.max(min, v));
const doisDigitos = (v) => limitar(Math.round(v), 0, 255).toString(16).padStart(2, '0');

/** @returns {[number, number, number]} de 0 a 255 */
const rgbDe = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hexDe = (rgb) => `#${rgb.map(doisDigitos).join('')}`;

const paraLinear = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const deLinear = (c) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

/** Luminância relativa da WCAG. */
const luminancia = (hex) => {
  const [r, g, b] = rgbDe(hex).map(paraLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const razao = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
/** Contraste WCAG, de 1 a 21. */
const contraste = (a, b) => razao(luminancia(a), luminancia(b));

/** @returns {{ l: number, c: number, h: number }} claridade 0 a 1, croma 0 a ~0,32, matiz em graus */
const oklchDe = (hex) => {
  const [r, g, b] = rgbDe(hex).map(paraLinear);
  const [l, m, s] = [
    Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
    Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
    Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b),
  ];
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return {
    l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    c: Math.hypot(a, bb),
    h: (Math.atan2(bb, a) * 180 / Math.PI + 360) % 360,
  };
};

const linearDe = ({ l, c, h }) => {
  const [a, b] = [c * Math.cos(h * Math.PI / 180), c * Math.sin(h * Math.PI / 180)];
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
  ];
};
const cabe = (rgb) => rgb.every((v) => v >= -0.0005 && v <= 1.0005);

/** De OKLCH para #rrggbb. O que a tela não mostra perde croma, e nunca claridade nem matiz. */
const hexDeOklch = ({ l, c, h }) => {
  const claridade = limitar(l, 0, 1);
  let rgb = linearDe({ l: claridade, c, h });
  if (!cabe(rgb)) {
    let [dentro, fora] = [0, c];
    for (let i = 0; i < 12; i += 1) {
      const meio = (dentro + fora) / 2;
      if (cabe(linearDe({ l: claridade, c: meio, h }))) dentro = meio; else fora = meio;
    }
    rgb = linearDe({ l: claridade, c: dentro, h });
  }
  return hexDe(rgb.map((v) => deLinear(limitar(v, 0, 1))));
};

/**
 * A cor mais próxima da pedida que tem o contraste mínimo sobre todas as bases. Muda só a claridade, e só o
 * que falta: se já passa, volta igual. O resultado é conferido já arredondado para #rrggbb.
 * @param {{ l, c, h }|string} cor
 * @param {string[]} bases
 * @param {number} minimo
 * @param {'escurecer'|'clarear'} sentido
 */
const garantirContraste = (cor, bases, minimo, sentido) => {
  const lch = typeof cor === 'string' ? oklchDe(cor) : cor;
  const fundos = bases.map(luminancia);
  const passa = (hex) => { const y = luminancia(hex); return fundos.every((f) => razao(y, f) >= minimo); };
  const inicial = typeof cor === 'string' ? cor : hexDeOklch(cor);
  if (passa(inicial)) return inicial;
  let falha = lch.l;
  let bom = sentido === 'escurecer' ? 0 : 1;
  let melhor = hexDeOklch({ ...lch, l: bom });
  for (let i = 0; i < 12; i += 1) {
    const meio = (falha + bom) / 2;
    const hex = hexDeOklch({ ...lch, l: meio });
    if (passa(hex)) { bom = meio; melhor = hex; } else falha = meio;
  }
  return melhor;
};

module.exports = { normalizarCor, luminancia, contraste, oklchDe, hexDeOklch, garantirContraste };
