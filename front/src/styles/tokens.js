// Módulo: styles/tokens
// Responsabilidade: fonte única de cor, raio, espaço, tipografia e sombra. Movimento fica em
//   motion/tokens.js. Ver styles/CLAUDE.md antes de criar qualquer valor novo.
// Depende de: nada (constantes puras)
//
// Duas escolhas independentes: o JEITO de quem está usando (azul ou rosa) e o TEMA (claro, que é o
// principal, ou escuro). O tom de cada PESSOA não depende de nenhum dos dois: é o mesmo nas duas telas.
// Com uma COR DA CASA escolhida (EC-14), styles/paleta deriva dela tudo isso, inclusive os tons das pessoas. Só os
// cantos do jeito e o sentido de erro e de acerto ficam.

/** Neutros e estados. Iguais nos dois jeitos. O escuro é grafite, sem puxar para nenhuma das duas cores. */
export const NEUTROS = {
  claro: {
    superficie: '#FFFFFF', trilho: '#F0F2F7', linha: '#E6E9F1', contorno: '#7E86A1',
    titulo: '#2A3450', texto: '#465070', apagado: '#5A6381',
    casa: '#9DA8C3', positivo: '#2B7358', negativo: '#7E2547',
    veu: 'rgba(42, 52, 80, 0.4)', sombra: '0 18px 48px rgba(42, 52, 80, 0.18)',
  },
  escuro: {
    superficie: '#1B1E23', trilho: '#292D34', linha: '#30353D', contorno: '#828B99',
    titulo: '#F4F6F8', texto: '#CDD3DB', apagado: '#A5ADB8',
    casa: '#5F6A7E', positivo: '#8FD3B4', negativo: '#FFC9C9',
    veu: 'rgba(6, 7, 9, 0.66)', sombra: '0 18px 48px rgba(0, 0, 0, 0.5)',
  },
};

/**
 * A terceira cor: a mistura das duas. Azul e rosa ficam lado a lado, com um respiro pérola no meio;
 * fundidos direto, virariam roxo. Não é de nenhuma das pessoas.
 * inicio/meio/fim: preenchimento, com `TINTA` por cima · azul/rosa: traço fino, metade de cada.
 */
export const MISTURA = {
  claro: { inicio: '#8CC4F2', meio: '#F0EDF2', fim: '#FBA6C3', azul: '#3F83C4', rosa: '#D4567F' },
  escuro: { inicio: '#8CC4F2', meio: '#ECEAEE', fim: '#FBA6C3', azul: '#6FB1EC', rosa: '#F08DAE' },
};

/** O jeito de quem está usando: fundo, cor de ação e cantos. */
export const JEITOS = {
  azul: {
    raio: '10px', raioMenor: '8px', raioMaior: '16px',
    claro: { fundo: '#FBFCFE', acao: '#28608F', acaoTexto: '#FFFFFF', acaoSuave: '#EAF4FD' },
    escuro: { fundo: '#111418', acao: '#A9D0F3', acaoTexto: '#14202E', acaoSuave: '#202A33' },
  },
  rosa: {
    raio: '20px', raioMenor: '14px', raioMaior: '24px',
    claro: { fundo: '#FFF9FB', acao: '#A23B63', acaoTexto: '#FFFFFF', acaoSuave: '#FDEEF3' },
    escuro: { fundo: '#141315', acao: '#F7B4C8', acaoTexto: '#33141F', acaoSuave: '#2C272B' },
  },
};

/**
 * Tons de cada pessoa. `2` é o da segunda pessoa quando as duas escolheram a mesma cor.
 * vivo: círculo, avatar e barra, com `--tinta` por cima; é o tom bebê nos dois temas · suave: preenchimento
 * grande com texto do tema por cima · fundo: painel · forte: marca fina · texto: texto sobre `fundo`.
 */
export const PESSOAS = {
  claro: {
    azul: { vivo: '#BFDDF6', suave: '#BFDDF6', fundo: '#EAF4FD', forte: '#5590CB', texto: '#28608F', linha: '#CFE2F3' },
    rosa: { vivo: '#FACBDB', suave: '#FACBDB', fundo: '#FDEEF3', forte: '#D2708F', texto: '#A23B63', linha: '#F5D5E0' },
    azul2: { vivo: '#99C3EA', suave: '#99C3EA', fundo: '#DCEAF8', forte: '#1D5E97', texto: '#1F4E76', linha: '#BDD5EC' },
    rosa2: { vivo: '#F1A7C0', suave: '#F1A7C0', fundo: '#FBE0E9', forte: '#9A3A60', texto: '#82294C', linha: '#EFC3D2' },
  },
  escuro: {
    azul: { vivo: '#9CC8EE', suave: '#28465F', fundo: '#1C242B', forte: '#5E9FDB', texto: '#A9D0F3', linha: '#31404D' },
    rosa: { vivo: '#F4B3C7', suave: '#5C3543', fundo: '#262124', forte: '#E0769A', texto: '#F7B4C8', linha: '#48363D' },
    azul2: { vivo: '#6699C9', suave: '#1E354A', fundo: '#182027', forte: '#A9D0F3', texto: '#C6E0F7', linha: '#293743' },
    rosa2: { vivo: '#CF7D99', suave: '#462935', fundo: '#241C1F', forte: '#F7B4C8', texto: '#FACEDB', linha: '#3F2F35' },
  },
};
/** Letra sobre `vivo` e sobre a mistura: escura nos dois temas. */
export const TINTA = { claro: '#2A3450', escuro: '#1A1F2B' };

/**
 * Páginas públicas, vistas por quem ainda não entrou: beges quentes, sempre claras (sem par no escuro).
 * Só o que muda em relação ao claro; o resto vem de NEUTROS, PESSOAS e do jeito azul. A ação é a cor do título,
 * porque quem visita ainda não escolheu azul ou rosa. `areia` é faixa e mesa; `cafe*`, `folha*` e `noite`, só da
 * ilustração. Num aparelho que já viu uma cor da casa (EC-14), os degraus são os mesmos, na cor dela (styles/paleta).
 * O bege não puxa para o amarelo. `apagado` não vai sobre os tons `vivo`.
 */
export const PUBLICO = {
  claro: {
    fundo: '#F8F4F0', superficie: '#FFFDFB', areia: '#EBE2DA', trilho: '#E9E0D8', linha: '#DDD1C7', contorno: '#8A7D74',
    acao: '#2A3450', acaoTexto: '#FFFDFB', noite: '#2A3450',
    cafe: '#7B6257', cafeLuz: '#A48A7E', cafeComLeite: '#C9AFA0', cafeComLeiteLuz: '#E2D0C5', sombraDaMesa: '#5B4A40',
    folha: '#9DB2A4', folhaLuz: '#BCCBC0',
  },
};

/**
 * Cores prontas da casa (EC-14). A primeira é a original: sem cor escolhida, valem os tokens deste arquivo. Das
 * outras só se guarda uma cor; o resto do site vem de styles/paleta. Nenhuma é amarela nem roxa (há teste).
 */
export const CORES_DA_CASA = [
  { nome: 'Azul e rosa', cor: null },
  { nome: 'Céu', cor: '#5aa5dc' },
  { nome: 'Mar', cor: '#3fb0b0' },
  { nome: 'Folha', cor: '#5fb283' },
  { nome: 'Pêssego', cor: '#ee9468' },
  { nome: 'Coral', cor: '#f07a70' },
  { nome: 'Framboesa', cor: '#e06a92' },
  { nome: 'Areia', cor: '#bd9a86' },
  { nome: 'Grafite', cor: '#7d8896' },
];
/** De onde o painel livre parte quando a casa ainda está na original. */
export const COR_INICIAL = '#5aa5dc';

/** Largura em que a navegação desce para a barra inferior e as colunas viram uma só. */
export const CELULAR = '760px';
/** Largura em que Nossa casa, Investimentos e Relatórios cabem no topo. */
export const LARGO = '1040px';
/** Largura em que cabe mais uma coluna: o monitor de mesa. Abaixo dela, a tela de sempre. */
export const AMPLO = '1600px';
/** Do menu e do conteúdo: quase a tela toda, com margem que cresce junto. Só num monitor gigante sobra lateral. */
export const LARGURA = { maxima: '1888px', margem: 'clamp(32px, 3.4vw, 64px)' };

/** Escala de espaço: --e1 a --e8. */
export const ESPACOS = ['4px', '8px', '12px', '16px', '24px', '32px', '44px', '56px'];

const TIPOGRAFIA = {
  '--f-titulo': '"Outfit", "Segoe UI", sans-serif',
  '--f-texto': '"Nunito", "Segoe UI", sans-serif',
  '--t-mini': '14px', '--t-corpo': '16px', '--t-destaque': '18px',
  '--t-h2': '22px', '--t-h1': '32px', '--t-livre': '76px',
};

export const kebab = (nome) => nome.replace(/[A-Z]/g, (l) => `-${l.toLowerCase()}`);
export const paraCss = (variaveis) => Object.entries(variaveis).map(([nome, valor]) => `${nome}: ${valor};`).join('\n');

export const cssDaMistura = ({ inicio, meio, fim, azul, rosa }) => ({
  '--mistura': `linear-gradient(105deg, ${inicio} 6%, ${meio} 50%, ${fim} 94%)`,
  '--mistura-fina': `linear-gradient(90deg, ${azul} 50%, ${rosa} 50%)`,
});

/** Variáveis que não dependem do jeito: neutros, mistura e tons das pessoas. */
export const cssDoTema = (tema) => paraCss({
  ...Object.fromEntries(Object.entries(NEUTROS[tema]).map(([nome, valor]) => [`--${kebab(nome)}`, valor])),
  ...cssDaMistura(MISTURA[tema]),
  '--tinta': TINTA[tema],
  // Marca-texto: atrás de letra clara, os tons grandes das pessoas, que já garantem o contraste.
  '--marca-texto': tema === 'claro' ? 'var(--mistura)'
    : 'linear-gradient(105deg, var(--p-azul-suave) 10%, var(--trilho) 50%, var(--p-rosa-suave) 90%)',
  // O clarão no topo das telas e a sombra do Lançar: uma cor de cada lado.
  '--clarao-inicio': 'var(--p-azul-fundo)', '--clarao-fim': 'var(--p-rosa-fundo)',
  '--brilho-inicio': 'var(--p-azul-forte)', '--brilho-fim': 'var(--p-rosa-forte)', '--brilho-erro': 'var(--p-rosa-forte)',
  '--luz': tema === 'claro' ? 'rgba(255, 255, 255, 0.7)' : 'rgba(255, 255, 255, 0.12)',
  ...Object.fromEntries(Object.entries(PESSOAS[tema]).flatMap(([tom, cores]) =>
    Object.entries(cores).map(([nome, valor]) => [`--p-${tom}-${nome}`, valor]))),
});

export const cssDoJeito = (jeito, tema) => paraCss({
  ...Object.fromEntries(Object.entries(JEITOS[jeito][tema]).map(([nome, valor]) => [`--${kebab(nome)}`, valor])),
  '--raio': JEITOS[jeito].raio,
  '--raio-menor': JEITOS[jeito].raioMenor,
  '--raio-maior': JEITOS[jeito].raioMaior,
});

/** O tema claro inteiro com os beges por cima. Usado só por `EstiloPublico`. */
export const cssDoPublico = () => [
  cssDoTema('claro'), cssDoJeito('azul', 'claro'),
  paraCss(Object.fromEntries(Object.entries(PUBLICO.claro).map(([nome, valor]) => [`--${kebab(nome)}`, valor]))),
].join('\n');

export const cssFixo = () => paraCss({
  ...TIPOGRAFIA,
  ...Object.fromEntries(ESPACOS.map((valor, i) => [`--e${i + 1}`, valor])),
});
