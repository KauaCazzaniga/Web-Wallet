// Módulo: styles/paleta
// Responsabilidade: a partir da cor da casa (EC-14), o site inteiro nos dois temas e a página inicial: superfícies,
//   texto, ação, os dois tons das pessoas, mistura e sombras. Mesmos nomes de styles/tokens, que continua
//   valendo quando não há cor escolhida.
// Depende de: utils/cor, utils/pessoas (qual tom é de quem), styles/tokens
//
// A claridade de cada superfície e de cada tom é fixa, e só o matiz vem da cor escolhida: por isso o contraste e
// a diferença entre as duas pessoas valem para qualquer cor. Onde a cor vira texto, botão ou marca, só a claridade
// muda, e só o que falta. Os cantos, a tipografia e o sentido de erro e de acerto não passam por aqui.

import { contraste, garantirContraste, hexDeHsl, hexDeOklch, normalizarCor, oklchDe } from '../utils/cor';
import { TOM_NA_CASA } from '../utils/pessoas';
import { JEITOS, NEUTROS, PESSOAS, PUBLICO, TINTA, cssDaMistura, cssDoPublico, kebab, paraCss } from './tokens';

/** Croma a partir do qual a cor tinge o fundo por inteiro. Abaixo disso tinge menos: cinza dá um site cinza. */
const CROMA_CHEIO = 0.08;
const [TEXTO, MARCA] = [4.5, 3];

/** [claridade, croma] em OKLCH de cada neutro. A claridade é a dos neutros originais. */
const RECEITA = {
  claro: {
    fundo: [0.984, 0.012], superficie: [0.996, 0.004], trilho: [0.945, 0.022], linha: [0.915, 0.027],
    acaoSuave: [0.953, 0.03], claraoInicio: [0.945, 0.044], claraoFim: [0.958, 0.03],
    titulo: [0.33, 0.055], texto: [0.43, 0.045], apagado: [0.5, 0.038], contorno: [0.62, 0.04], casa: [0.5, 0.03],
  },
  escuro: {
    fundo: [0.185, 0.016], superficie: [0.232, 0.019], trilho: [0.295, 0.024], linha: [0.335, 0.027],
    acaoSuave: [0.3, 0.042], claraoInicio: [0.27, 0.05], claraoFim: [0.235, 0.032],
    titulo: [0.972, 0.006], texto: [0.865, 0.014], apagado: [0.745, 0.02], contorno: [0.63, 0.026], casa: [0.43, 0.03],
  },
};
/** A página inicial, sempre clara: os degraus dos beges de PUBLICO. `noite` é o céu da janela. */
const RECEITA_PUBLICA = {
  fundo: [0.967, 0.016], superficie: [0.994, 0.005], areia: [0.917, 0.034], trilho: [0.91, 0.03], linha: [0.868, 0.036],
  noite: [0.33, 0.07],
};
/**
 * As duas pessoas, na mesma família da cor: uma clara e uma escura. É a claridade que separa uma da outra, para
 * valer também para quem não distingue cores e para uma casa cinza. Os papéis são os de PESSOAS (styles/tokens), e
 * a série da casa (`casa`) fica um degrau abaixo das duas.
 */
const TONS = {
  claro: {
    claro: { vivo: [0.905, 0.062], suave: [0.905, 0.062], fundo: [0.966, 0.02], forte: [0.61, 0.11], texto: [0.47, 0.09], linha: [0.905, 0.034] },
    escuro: { vivo: [0.74, 0.105], suave: [0.745, 0.1], fundo: [0.932, 0.036], forte: [0.43, 0.1], texto: [0.38, 0.085], linha: [0.85, 0.05] },
  },
  escuro: {
    claro: { vivo: [0.875, 0.07], suave: [0.465, 0.07], fundo: [0.275, 0.03], forte: [0.82, 0.09], texto: [0.87, 0.06], linha: [0.375, 0.04] },
    escuro: { vivo: [0.635, 0.11], suave: [0.335, 0.055], fundo: [0.222, 0.026], forte: [0.61, 0.11], texto: [0.76, 0.08], linha: [0.315, 0.034] },
  },
};
/**
 * Erro e acerto não seguem a cor da casa: vermelho e verde sempre. O primeiro é o original; os outros só entram
 * quando a casa é quase da mesma cor, e aí vale o que mais se afasta dela.
 */
const SENTIDO = {
  claro: {
    positivo: [NEUTROS.claro.positivo, '#124a2f', '#00382b'],
    negativo: [NEUTROS.claro.negativo, '#8a1c1c', '#4a0d12', '#860b45', '#7a2a00'],
  },
  escuro: {
    positivo: [NEUTROS.escuro.positivo, '#c3f0d6', '#5fe0b0'],
    negativo: [NEUTROS.escuro.negativo, '#ff9e8f', '#ffd6cf', '#ffb0cc', '#ffbba3'],
  },
};
/** Distância em OKLab entre a ação e o que diz erro ou acerto. */
const AFASTADO = 0.09;
/** Claridade da ação: `cheia` numa cor viva, `cinza` numa cor sem matiz, que sem isso pareceria texto apagado. */
const ACAO = { claro: { cheia: 0.62, cinza: 0.3 }, escuro: { cheia: 0.69, cinza: 0.93 } };
/** A mistura sempre leva `--tinta` por cima, então é clara nos dois temas. Perto da cor escolhida, sem ofuscar. */
const MISTURA_DA_CASA = { menor: 0.8, maior: 0.9, croma: 0.15 };

const limitar = (v, min, max) => Math.min(max, Math.max(min, v));
/** Distância entre duas cores em OKLab: 0,02 já é difícil de notar. */
export const distanciaEntre = (a, b) => {
  const [x, y] = [a, b].map(oklchDe).map(({ l, c, h }) => [l, c * Math.cos(h * Math.PI / 180), c * Math.sin(h * Math.PI / 180)]);
  return Math.hypot(...x.map((v, i) => v - y[i]));
};
const comAlfa = (hex, alfa) => `color-mix(in srgb, ${hex} ${alfa}%, transparent)`;

/**
 * As cores de um tema. Tudo em #rrggbb, para o teste medir o que a tela mostra.
 * @param {{ publica?: boolean }} [opcoes] - a página inicial, que escreve também sobre a areia e sobre os tons
 */
const montarTema = (cor, tema, { publica = false } = {}) => {
  const { l, c, h } = oklchDe(cor);
  const forca = Math.min(1, c / CROMA_CHEIO);
  const tinta = (claridade, croma) => ({ l: claridade, c: croma * forca, h });
  const emHex = (receita) => Object.fromEntries(Object.entries(receita).map(([nome, valores]) => [nome, hexDeOklch(tinta(...valores))]));
  const neutro = emHex({ ...RECEITA[tema], ...(publica && RECEITA_PUBLICA) });
  const legivel = tema === 'claro' ? 'escurecer' : 'clarear';

  const tons = Object.values(TONS[tema]).map(emHex);
  const pagina = ['fundo', 'superficie', 'trilho', 'acaoSuave', 'claraoInicio', 'claraoFim', ...(publica ? ['areia'] : [])].map((nome) => neutro[nome]);
  const bases = [...pagina, ...tons.map((t) => t.fundo)];
  const texto = (valor, extras = []) => garantirContraste(valor, [...bases, ...extras], TEXTO, legivel);
  const marca = (valor) => garantirContraste(valor, bases, MARCA, legivel);

  const [clara, escuraDaDupla] = tons.map((t) => ({
    ...t, vivo: garantirContraste(t.vivo, [TINTA[tema]], TEXTO, 'clarear'), forte: marca(t.forte), texto: texto(t.texto),
  }));
  const pessoas = { claro: clara, escuro: escuraDaDupla };
  const preenchimentos = Object.values(pessoas).flatMap((t) => (publica ? [t.suave, t.vivo] : [t.suave]));

  const { cheia, cinza } = ACAO[tema];
  const limite = cinza + (cheia - cinza) * forca ** 2;
  const passou = tema === 'claro' ? l > limite : l < limite;
  const acao = texto(passou ? { l: limite, c, h } : cor);
  const [letraClara, letraEscura] = ['#ffffff', hexDeOklch(tinta(0.22, 0.035))];
  const sentido = (nome, extras) => {
    const opcoes = SENTIDO[tema][nome].map((valor) => texto(valor.toLowerCase(), extras));
    const longe = (o) => distanciaEntre(o, acao);
    return opcoes.find((o) => longe(o) >= AFASTADO) || opcoes.reduce((a, b) => (longe(b) > longe(a) ? b : a));
  };

  // Traço fino: duas metades, a da ação e um tom afastado dela, para continuarem sendo duas.
  const daAcao = oklchDe(acao);
  const vizinha = tema === 'claro' ? Math.max(0.7, l) : daAcao.l + (daAcao.l > 0.8 ? -0.16 : 0.14);
  const traco = marca({ ...daAcao, l: vizinha, c });

  // Os dois lados da mistura: a cor escolhida e um tom mais leve dela, com o respiro claro no meio.
  const cheio = { l: limitar(l, MISTURA_DA_CASA.menor, MISTURA_DA_CASA.maior), c: Math.min(c, MISTURA_DA_CASA.croma), h };
  const comTinta = (valor) => garantirContraste(valor, [TINTA[tema]], TEXTO, 'clarear');

  return {
    ...neutro,
    titulo: texto(neutro.titulo, preenchimentos),
    texto: texto(neutro.texto, publica ? preenchimentos : []),
    apagado: texto(neutro.apagado),
    contorno: marca(neutro.contorno),
    positivo: sentido('positivo'),
    negativo: sentido('negativo', preenchimentos),
    acao,
    acaoTexto: contraste(letraClara, acao) >= TEXTO ? letraClara : letraEscura,
    pessoas,
    misturaInicio: comTinta({ ...cheio, l: Math.min(0.92, cheio.l + 0.06), c: cheio.c * 0.6 }),
    misturaMeio: comTinta(tinta(0.965, 0.012)),
    misturaFim: comTinta(cheio),
    tracoInicio: traco,
    tracoFim: acao,
  };
};

/**
 * @param {string|null} cor - cor da casa
 * @returns {{ claro: Record<string, string>, escuro: Record<string, string> }|null} null: vale a original
 */
export const paletaDaCasa = (cor) => {
  const valida = normalizarCor(cor);
  return valida && { claro: montarTema(valida, 'claro'), escuro: montarTema(valida, 'escuro') };
};

/** A página inicial na cor da casa. null: valem os beges de PUBLICO. */
export const paletaPublica = (cor) => {
  const valida = normalizarCor(cor);
  return valida && montarTema(valida, 'claro', { publica: true });
};

/** Diferença de claridade que dá para notar. */
const NOTAVEL = 0.03;

/**
 * O que mudou na cor onde ela vira texto e botão, no tema em uso.
 * @returns {'escuro'|'claro'|null} o tom usado é mais escuro ou mais claro; null: é a cor escolhida
 */
export const ajusteDaCor = (cor, tema) => {
  const paleta = paletaDaCasa(cor);
  if (!paleta || Math.abs(oklchDe(paleta[tema].acao).l - oklchDe(cor).l) < NOTAVEL) return null;
  return tema === 'claro' ? 'escuro' : 'claro';
};

/** Miniatura de uma opção: os tons das duas pessoas e a cor dos botões, sobre o fundo que o site vai ter. */
export const amostraDe = (cor, tema) => {
  const p = paletaDaCasa(cor)?.[tema];
  if (p) return { fundo: p.acaoSuave, a: p.pessoas.claro.vivo, b: p.pessoas.escuro.vivo, encontro: p.acao };
  const { azul, rosa } = PESSOAS[tema];
  return { fundo: JEITOS.azul[tema].acaoSuave, a: azul.vivo, b: rosa.vivo, encontro: NEUTROS[tema].superficie };
};

const matizes = (s, l) => [0, 60, 120, 180, 240, 300, 360].map((h) => hexDeHsl({ h, s, l })).join(', ');
/** Todas as cores: matiz na horizontal, do branco ao preto na vertical. É o que `hexDeHsl` devolve em cada ponto. */
export const ESPECTRO = `linear-gradient(#ffffff, #ffffff00 50%, #00000000 50%, #000000), linear-gradient(90deg, ${matizes(1, 0.5)})`;
/** Todas as cores em roda, mais suaves, para o ícone de "Outra cor". */
export const RODA = `conic-gradient(${matizes(0.72, 0.7)})`;

const cssDeUmTema = (p, tema) => {
  const { misturaInicio, misturaMeio, misturaFim, tracoInicio, tracoFim, pessoas, ...cores } = p;
  const escuro = tema === 'escuro';
  return paraCss({
    ...Object.fromEntries(Object.entries(cores).map(([nome, valor]) => [`--${kebab(nome)}`, valor])),
    ...cssDaMistura({ inicio: misturaInicio, meio: misturaMeio, fim: misturaFim, azul: tracoInicio, rosa: tracoFim }),
    '--marca-texto': escuro ? `linear-gradient(105deg, ${p.acaoSuave} 10%, ${p.trilho} 50%, ${p.claraoInicio} 90%)` : 'var(--mistura)',
    '--brilho-inicio': misturaFim,
    '--brilho-fim': tracoInicio,
    // O aviso tem as cores trocadas: o erro nele usa o tom do outro tema.
    '--brilho-erro': NEUTROS[escuro ? 'claro' : 'escuro'].negativo,
    ...Object.fromEntries(Object.entries(TOM_NA_CASA).flatMap(([tom, qual]) =>
      Object.entries(pessoas[qual]).map(([nome, valor]) => [`--p-${tom}-${nome}`, valor]))),
    '--veu': comAlfa(escuro ? p.fundo : p.titulo, escuro ? 72 : 40),
    '--sombra': escuro ? '0 18px 48px rgba(0, 0, 0, 0.5)' : `0 18px 48px ${comAlfa(p.titulo, 18)}`,
  });
};

/** @param {object} paleta - de `paletaDaCasa`: só cores conferidas ou calculadas aqui entram no texto */
export const cssDaPaleta = (paleta) => ({ claro: cssDeUmTema(paleta.claro, 'claro'), escuro: cssDeUmTema(paleta.escuro, 'escuro') });
/** A página inicial: os objetos da ilustração (café, madeira e folha) ficam como em PUBLICO; o resto é da paleta. */
export const cssDaPaletaPublica = (paleta) => `${cssDoPublico()}\n${cssDeUmTema(paleta, 'claro')}`;
