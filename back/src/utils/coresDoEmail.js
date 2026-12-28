// Util: coresDoEmail
// Responsabilidade: as cores do e-mail, as mesmas da página inicial do site: os beges com azul e rosa ou, com uma cor
//   da casa (EC-14), os mesmos degraus na cor dela. Gêmea da parte clara de front/src/styles/paleta.js e dos valores
//   de front/src/styles/tokens.js: leitor de e-mail não lê variável CSS, então a conta é feita aqui. Puro.
// Depende de: utils/cor

'use strict';

const { contraste, garantirContraste, hexDeOklch, normalizarCor, oklchDe } = require('./cor');

/** Letra sobre a mistura, em qualquer cor de casa. */
const TINTA = '#2a3450';
const ORIGINAL = Object.freeze({
    fundo: '#f8f4f0', superficie: '#fffdfb', linha: '#ddd1c7', titulo: '#2a3450', texto: '#465070', apagado: '#5a6381',
    acao: '#2a3450', acaoTexto: '#fffdfb', tinta: TINTA,
    misturaInicio: '#8cc4f2', misturaMeio: '#f0edf2', misturaFim: '#fba6c3', tracoInicio: '#3f83c4', tracoFim: '#d4567f',
});

const CROMA_CHEIO = 0.08;
const [TEXTO, MARCA] = [4.5, 3];
/** [claridade, croma] em OKLCH. */
const PAGINA = {
    fundo: [0.967, 0.016], superficie: [0.994, 0.005], trilho: [0.91, 0.03], acaoSuave: [0.953, 0.03],
    claraoInicio: [0.945, 0.044], claraoFim: [0.958, 0.03], areia: [0.917, 0.034],
};
const LETRAS = { titulo: [0.33, 0.055], texto: [0.43, 0.045], apagado: [0.5, 0.038] };
const LINHA = [0.868, 0.036];
const TONS = [
    { vivo: [0.905, 0.062], suave: [0.905, 0.062], fundo: [0.966, 0.02] },
    { vivo: [0.74, 0.105], suave: [0.745, 0.1], fundo: [0.932, 0.036] },
];
const ACAO = { cheia: 0.62, cinza: 0.3 };
const MISTURA = { menor: 0.8, maior: 0.9, croma: 0.15 };

/**
 * @param {string|null} [corDaCasa] - o que não for uma cor vale como sem cor: nada além de #rrggbb chega ao HTML
 * @returns {Record<string, string>} tudo em #rrggbb
 */
const coresDoEmail = (corDaCasa) => {
    const cor = normalizarCor(corDaCasa);
    if (!cor) return ORIGINAL;
    const { l, c, h } = oklchDe(cor);
    const forca = Math.min(1, c / CROMA_CHEIO);
    const tinta = ([claridade, croma]) => ({ l: claridade, c: croma * forca, h });
    const hex = (receita) => hexDeOklch(tinta(receita));

    const pagina = Object.values(PAGINA).map(hex);
    const comTinta = (valor) => garantirContraste(valor, [TINTA], TEXTO, 'clarear');
    const bases = [...pagina, ...TONS.map((t) => hex(t.fundo))];
    const preenchimentos = TONS.flatMap((t) => [hex(t.suave), comTinta(hex(t.vivo))]);
    const texto = (valor, extras = []) => garantirContraste(valor, [...bases, ...extras], TEXTO, 'escurecer');

    const limite = ACAO.cinza + (ACAO.cheia - ACAO.cinza) * forca ** 2;
    const acao = texto(l > limite ? { l: limite, c, h } : cor);
    const cheio = { l: Math.min(MISTURA.maior, Math.max(MISTURA.menor, l)), c: Math.min(c, MISTURA.croma), h };

    return {
        fundo: hex(PAGINA.fundo),
        superficie: hex(PAGINA.superficie),
        linha: hex(LINHA),
        titulo: texto(hex(LETRAS.titulo), preenchimentos),
        texto: texto(hex(LETRAS.texto), preenchimentos),
        apagado: texto(hex(LETRAS.apagado)),
        acao,
        acaoTexto: contraste('#ffffff', acao) >= TEXTO ? '#ffffff' : hex([0.22, 0.035]),
        tinta: TINTA,
        misturaInicio: comTinta({ ...cheio, l: Math.min(0.92, cheio.l + 0.06), c: cheio.c * 0.6 }),
        misturaMeio: comTinta(tinta([0.965, 0.012])),
        misturaFim: comTinta(cheio),
        tracoInicio: garantirContraste({ ...oklchDe(acao), l: Math.max(0.7, l), c }, bases, MARCA, 'escurecer'),
        tracoFim: acao,
    };
};

module.exports = { coresDoEmail };
