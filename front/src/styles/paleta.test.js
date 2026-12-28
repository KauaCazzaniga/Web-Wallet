// Testes: o site moldado na cor da casa (EC-14). O contraste vale para QUALQUER cor, então a varredura passa
// por uma grade do cubo RGB inteiro, além das prontas e dos extremos.
import { describe, it, expect } from 'vitest';
import { contraste, hexDe, oklchDe, rgbDe } from '../utils/cor';
import { CORES_DA_CASA, COR_INICIAL, NEUTROS, PUBLICO, TINTA, cssDoPublico } from './tokens';
import { ajusteDaCor, amostraDe, cssDaPaleta, cssDaPaletaPublica, distanciaEntre, paletaDaCasa, paletaPublica } from './paleta';

const DEGRAUS = [0, 23, 46, 70, 93, 116, 139, 162, 185, 209, 232, 255];
const PRONTAS = CORES_DA_CASA.map((c) => c.cor).filter(Boolean);
const GRADE = [
  ...DEGRAUS.flatMap((r) => DEGRAUS.flatMap((g) => DEGRAUS.map((b) => hexDe([r, g, b])))),
  ...PRONTAS, '#ffff00', '#ccff00', '#39ff14', '#ff00ff', '#00ffff', '#0a0a0a', '#fefefe', '#777777', '#010100',
];
const PALETAS = GRADE.map((cor) => [cor, paletaDaCasa(cor)]);
/** A página inicial é clara e tem superfícies próprias; de resto, segue as mesmas regras. */
const PUBLICAS = GRADE.map((cor) => [cor, { publica: paletaPublica(cor) }]);
const TEMAS = ['claro', 'escuro'];
const CENARIOS = [...TEMAS, 'publica'];
const temaDe = (cenario) => (cenario === 'escuro' ? 'escuro' : 'claro');

const misturar = (a, b, parte) => { const [x, y] = [rgbDe(a), rgbDe(b)]; return hexDe(x.map((v, i) => v * parte + y[i] * (1 - parte))); };
/** O pior valor de uma medida em toda a grade, com a cor em que ele acontece. */
const pior = (tema, medir) => (tema === 'publica' ? PUBLICAS : PALETAS).reduce((atual, [cor, p]) => {
  const valor = medir(p[tema]);
  return valor < atual.valor ? { cor, valor } : atual;
}, { cor: null, valor: Infinity });
const menorContraste = (textos, bases) => Math.min(...textos.flatMap((t) => bases.map((b) => contraste(t, b))));

const dosDois = (p, papel) => Object.values(p.pessoas).map((t) => t[papel]);
const pagina = (p) => [p.fundo, p.superficie, p.trilho, p.acaoSuave, p.claraoInicio, p.claraoFim, ...(p.areia ? [p.areia] : [])];
const bases = (p) => [...pagina(p), ...dosDois(p, 'fundo')];
const mistura = (p) => [p.misturaInicio, p.misturaMeio, p.misturaFim];

it('a varredura passa de mil cores', () => expect(GRADE.length).toBeGreaterThan(1700));

describe.each(CENARIOS)('contraste em qualquer cor: %s', (tema) => {
  it.each(['titulo', 'texto', 'apagado', 'positivo', 'negativo', 'acao'])('%s tem 4,5:1 sobre toda superfície e sobre o painel de cada pessoa', (nome) => {
    const { cor, valor } = pior(tema, (p) => menorContraste([p[nome]], bases(p)));
    expect(valor, `pior em ${cor}`).toBeGreaterThanOrEqual(4.5);
  });
  it('o texto do botão tem 4,5:1, parado e sob o mouse', () => {
    const { cor, valor } = pior(tema, (p) => menorContraste([p.acaoTexto], [p.acao, misturar(p.acao, p.titulo, 0.9)]));
    expect(valor, `pior em ${cor}`).toBeGreaterThanOrEqual(4.5);
  });
  it('sobre o tom de quem pagou, a inicial, o valor e o aviso de que passou do limite têm 4,5:1', () => {
    const { cor, valor } = pior(tema, (p) => Math.min(
      menorContraste([TINTA[temaDe(tema)]], dosDois(p, 'vivo')), menorContraste([p.titulo, p.negativo], dosDois(p, 'suave')),
      menorContraste(dosDois(p, 'texto'), bases(p)), tema === 'publica' ? menorContraste([p.titulo, p.texto], dosDois(p, 'vivo')) : Infinity,
    ));
    expect(valor, `pior em ${cor}`).toBeGreaterThanOrEqual(4.5);
  });
  it('a letra tem 4,5:1 em toda a mistura e no marca-texto, e o aviso em cores trocadas também', () => {
    const { cor, valor } = pior(tema, (p) => Math.min(
      menorContraste([TINTA[temaDe(tema)]], mistura(p)), contraste(p.fundo, p.titulo), menorContraste([p.titulo], tema === 'escuro' ? [p.acaoSuave, p.trilho, p.claraoInicio] : mistura(p)),
    ));
    expect(valor, `pior em ${cor}`).toBeGreaterThanOrEqual(4.5);
  });
  it('contorno, foco, traço fino e marca de cada pessoa têm 3:1', () => {
    const { cor, valor } = pior(tema, (p) => menorContraste([p.contorno, p.acao, p.tracoInicio, p.tracoFim, ...dosDois(p, 'forte')], bases(p)));
    expect(valor, `pior em ${cor}`).toBeGreaterThanOrEqual(3);
  });
  it('erro continua vermelho e acerto continua verde, longe da cor do que se clica', () => {
    const vermelho = (cor) => { const { h, c } = oklchDe(cor); return c > 0.03 && (h > 345 || h < 45); };
    const verde = (cor) => { const { h, c } = oklchDe(cor); return c > 0.03 && h > 145 && h < 185; };
    const paletas = tema === 'publica' ? PUBLICAS : PALETAS;
    expect(paletas.filter(([, p]) => !vermelho(p[tema].negativo) || !verde(p[tema].positivo)).map(([cor]) => cor)).toEqual([]);
    const { cor, valor } = pior(tema, (p) => Math.min(distanciaEntre(p.negativo, p.acao), distanciaEntre(p.positivo, p.acao)));
    // 0,02 já é difícil de notar. No escuro o vermelho precisa ser muito claro para ser lido sobre os tons das
    // pessoas, e ali ele tem pouca cor para se afastar de uma casa rosada: 0,05 é o que cabe.
    expect(valor, `pior em ${cor}`).toBeGreaterThan(0.05);
  });
  it('o que se clica não se confunde com texto apagado, nem quando a cor é um cinza', () => {
    const { cor, valor } = pior(tema, (p) => distanciaEntre(p.acao, p.apagado));
    expect(valor, `pior em ${cor}`).toBeGreaterThan(0.03);
  });
  it('as duas metades do traço fino continuam sendo duas', () => {
    const { cor, valor } = pior(tema, (p) => distanciaEntre(p.tracoInicio, p.tracoFim));
    expect(valor, `pior em ${cor}`).toBeGreaterThan(0.03);
  });
});

// Só a claridade separa as duas pessoas, e ela é o que sobra para quem não distingue cores: a razão de contraste
// mede exatamente isso. A inicial, o nome e a legenda continuam sendo a segunda pista.
describe.each(CENARIOS)('os dois tons das pessoas, em qualquer cor: %s', (tema) => {
  const razao = (papel) => (p) => contraste(p.pessoas.claro[papel], p.pessoas.escuro[papel]);
  it.each([['vivo', 1.6], ['suave', 1.5], ['forte', 1.7]])('%s: um é bem mais claro que o outro', (papel, minimo) => {
    const { cor, valor } = pior(tema, razao(papel));
    expect(valor, `pior em ${cor}`).toBeGreaterThanOrEqual(minimo);
    for (const [, p] of tema === 'publica' ? PUBLICAS : PALETAS) expect(oklchDe(p[tema].pessoas.claro[papel]).l).toBeGreaterThan(oklchDe(p[tema].pessoas.escuro[papel]).l);
  });
  it('a série da casa, no gráfico, se separa das duas', () => {
    const { cor, valor } = pior(tema, (p) => menorContraste(dosDois(p, 'vivo'), [p.casa]));
    expect(valor, `pior em ${cor}`).toBeGreaterThanOrEqual(1.6);
  });
  it('são da família da cor escolhida', () => {
    for (const escolhida of PRONTAS) {
      const p = tema === 'publica' ? paletaPublica(escolhida) : paletaDaCasa(escolhida)[tema];
      for (const tom of dosDois(p, 'vivo')) {
        const diferenca = Math.abs(oklchDe(tom).h - oklchDe(escolhida).h) % 360;
        expect(Math.min(diferenca, 360 - diferenca), escolhida).toBeLessThan(6);
      }
    }
  });
});

describe('a página inicial na cor da casa', () => {
  it('mantém os degraus do bege, os objetos da ilustração na cor natural e o céu da janela escuro', () => {
    const degraus = (p) => ['superficie', 'fundo', 'areia', 'trilho', 'linha'].map((nome) => oklchDe(p[nome].toLowerCase()).l);
    const p = paletaPublica('#5fb283');
    degraus(p).forEach((l, i) => expect(Math.abs(l - degraus(PUBLICO.claro)[i])).toBeLessThan(0.02));
    expect(oklchDe(p.noite).l).toBeLessThan(0.4);
    const css = cssDaPaletaPublica(p);
    for (const nome of ['cafe', 'cafe-luz', 'cafe-com-leite', 'folha', 'folha-luz', 'sombra-da-mesa']) {
      expect(css.match(new RegExp(`--${nome}: `, 'g')), nome).toHaveLength(1);
    }
  });
  it('sem cor guardada, o bege é o de sempre', () => {
    expect(paletaPublica(null)).toBeNull();
    expect(paletaPublica('red')).toBeNull();
    expect(cssDoPublico()).toContain(`--fundo: ${PUBLICO.claro.fundo};`);
  });
});

describe('o site se molda na cor', () => {
  it('muda fundo, superfícies, linhas, texto, ação e mistura, e não só o botão', () => {
    for (const tema of TEMAS) {
      const [verde, coral] = [paletaDaCasa('#5fb283')[tema], paletaDaCasa('#f07a70')[tema]];
      for (const nome of ['fundo', 'superficie', 'trilho', 'linha', 'contorno', 'titulo', 'texto', 'acaoSuave', 'acao', 'misturaFim']) {
        expect(verde[nome], `${tema} ${nome}`).not.toBe(coral[nome]);
      }
    }
  });
  it('a cor escolhida é usada como veio quando já dá para ler; senão, muda só a claridade', () => {
    expect(paletaDaCasa('#1d5e97').claro.acao).toBe('#1d5e97');
    expect(ajusteDaCor('#1d5e97', 'claro')).toBeNull();
    expect(ajusteDaCor('#ffff00', 'claro')).toBe('escuro');
    expect(ajusteDaCor('#ffff00', 'escuro')).toBeNull();
    expect(ajusteDaCor('#0a1a3f', 'escuro')).toBe('claro');
    expect(Math.abs(oklchDe(paletaDaCasa('#5fb283').claro.acao).h - oklchDe('#5fb283').h)).toBeLessThan(3);
  });
  it('cinza, preto e branco dão um site neutro, sem inventar matiz', () => {
    for (const cor of ['#000000', '#808080', '#ffffff']) {
      const { positivo: _p, negativo: _n, pessoas, ...cores } = paletaDaCasa(cor).claro;
      expect(Math.max(...[...Object.values(cores), ...Object.values(pessoas).flatMap(Object.values)].map((c) => oklchDe(c).c)), cor).toBeLessThan(0.005);
    }
  });
  it('continua claro no claro e escuro no escuro', () => {
    expect(pior('claro', (p) => Math.min(...pagina(p).map((c) => oklchDe(c).l))).valor).toBeGreaterThan(0.93);
    expect(-pior('escuro', (p) => -Math.max(...pagina(p).map((c) => oklchDe(c).l))).valor).toBeLessThan(0.32);
  });
});

describe('cores prontas', () => {
  const matiz = (cor) => { const { h, c } = oklchDe(cor); return c < 0.02 ? null : h; };

  it('a primeira é a original, e as outras têm nome e cor próprios', () => {
    expect(CORES_DA_CASA[0]).toEqual({ nome: 'Azul e rosa', cor: null });
    expect(new Set(CORES_DA_CASA.map((c) => c.nome)).size).toBe(CORES_DA_CASA.length);
    expect(new Set(PRONTAS).size).toBe(CORES_DA_CASA.length - 1);
    expect(PRONTAS).toContain(COR_INICIAL);
  });
  it('nenhuma é amarela nem roxa, e nenhuma deixa o site amarelo ou roxo', () => {
    for (const cor of PRONTAS) for (const tema of TEMAS) {
      const { positivo: _p, negativo: _n, pessoas, ...cores } = paletaDaCasa(cor)[tema];
      for (const h of [cor, ...Object.values(cores), ...Object.values(pessoas).flatMap(Object.values)].map(matiz).filter((x) => x !== null)) {
        expect(h > 70 && h < 125, `${cor} amarela: ${h}`).toBe(false);
        expect(h > 275 && h < 345, `${cor} roxa: ${h}`).toBe(false);
      }
    }
  });
  it('dá para distinguir uma da outra pela amostra', () => {
    for (const tema of TEMAS) {
      const amostras = PRONTAS.map((cor) => amostraDe(cor, tema));
      amostras.forEach((a, i) => amostras.slice(i + 1).forEach((b) => expect(distanciaEntre(a.encontro, b.encontro)).toBeGreaterThan(0.03)));
    }
  });
});

describe('segurança do CSS', () => {
  it.each([null, undefined, '', 'red', '#fff', '#5aa5dc;}body{display:none}', { cor: '#5aa5dc' }])('%j não gera paleta: vale a original', (valor) => {
    expect(paletaDaCasa(valor)).toBeNull();
    expect(amostraDe(valor, 'claro')).toEqual(amostraDe(null, 'claro'));
  });
  it('o texto publicado só tem declarações de variável', () => {
    const { claro, escuro } = cssDaPaleta(paletaDaCasa('#5AA5DC'));
    const publica = cssDaPaletaPublica(paletaPublica('#5AA5DC'));
    for (const linha of `${claro}\n${escuro}\n${publica}`.split('\n')) expect(linha).toMatch(/^--[a-z0-9-]+: [#\w(),.% -]+;$/);
  });
});
