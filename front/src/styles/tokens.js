// Módulo: styles/tokens
// Responsabilidade: fonte única de cor, raio, espaço, tipografia e sombra. Movimento fica em
//   motion/tokens.js. Ver styles/CLAUDE.md antes de criar qualquer valor novo.
// Depende de: nada (constantes puras)
//
// Duas escolhas independentes: o JEITO de quem está usando (azul ou rosa) e o TEMA (claro, que é o
// principal, ou escuro). O tom de cada PESSOA não depende de nenhum dos dois: é o mesmo nas duas telas.

/**
 * Neutros, estados e a cor de contraste. Iguais nos dois jeitos.
 * `destaque` é o amarelo sol: a terceira cor, que não é de ninguém. Marca a ação principal, onde a pessoa
 * está, o que é de hoje, o que ainda vai cair e o encontro dos dois.
 */
export const NEUTROS = {
  claro: {
    superficie: '#FFFFFF', trilho: '#F0F2F7', linha: '#E6E9F1', contorno: '#7E86A1',
    titulo: '#2A3450', texto: '#465070', apagado: '#5A6381',
    casa: '#DDD0F0', positivo: '#2B7358', negativo: '#7E2547',
    destaque: '#FFC53D', destaqueTexto: '#2A3450', destaqueSuave: '#FFF1CC', destaqueForte: '#855600',
    veu: 'rgba(42, 52, 80, 0.4)', sombra: '0 18px 48px rgba(42, 52, 80, 0.18)',
  },
  escuro: {
    superficie: '#1F2534', trilho: '#2B3245', linha: '#323A50', contorno: '#7F89A8',
    titulo: '#F1F3FA', texto: '#C8CEE0', apagado: '#A3ACC5',
    casa: '#5D4F7D', positivo: '#8FD3B4', negativo: '#FBC1D3',
    destaque: '#FFCB52', destaqueTexto: '#241D0B', destaqueSuave: '#3F3520', destaqueForte: '#FFD97A',
    veu: 'rgba(8, 10, 16, 0.64)', sombra: '0 18px 48px rgba(0, 0, 0, 0.42)',
  },
};

/** O jeito de quem está usando: fundo, cor de ação e cantos. */
export const JEITOS = {
  azul: {
    raio: '10px', raioMenor: '8px', raioMaior: '16px',
    claro: { fundo: '#FBFCFE', acao: '#28608F', acaoTexto: '#FFFFFF', acaoSuave: '#EAF4FD' },
    escuro: { fundo: '#151A26', acao: '#A9D0F3', acaoTexto: '#14202E', acaoSuave: '#24344A' },
  },
  rosa: {
    raio: '20px', raioMenor: '14px', raioMaior: '24px',
    claro: { fundo: '#FFF9FB', acao: '#A23B63', acaoTexto: '#FFFFFF', acaoSuave: '#FDEEF3' },
    escuro: {
      fundo: '#1D1722', acao: '#F5B3C8', acaoTexto: '#2E1320', acaoSuave: '#412838',
      superficie: '#291F2F', trilho: '#392D41', linha: '#45374E',
    },
  },
};

/**
 * Tons de cada pessoa. `2` é o da segunda pessoa quando as duas escolheram a mesma cor.
 * suave: preenchimento grande · fundo: painel · forte: marca fina · texto: texto sobre `fundo`.
 */
export const PESSOAS = {
  claro: {
    azul: { suave: '#BFDDF6', fundo: '#EAF4FD', forte: '#5590CB', texto: '#28608F', linha: '#CFE2F3' },
    rosa: { suave: '#FACBDB', fundo: '#FDEEF3', forte: '#D2708F', texto: '#A23B63', linha: '#F5D5E0' },
    azul2: { suave: '#99C3EA', fundo: '#DCEAF8', forte: '#1D5E97', texto: '#1F4E76', linha: '#BDD5EC' },
    rosa2: { suave: '#F1A7C0', fundo: '#FBE0E9', forte: '#9A3A60', texto: '#82294C', linha: '#EFC3D2' },
  },
  escuro: {
    azul: { suave: '#35597C', fundo: '#1F2D3F', forte: '#5A95CE', texto: '#A9D0F3', linha: '#2F4258' },
    rosa: { suave: '#7D4059', fundo: '#362330', forte: '#CC7391', texto: '#F5B3C8', linha: '#523442' },
    azul2: { suave: '#22405F', fundo: '#1A2636', forte: '#A9D0F3', texto: '#C6E0F7', linha: '#2A3C52' },
    rosa2: { suave: '#552539', fundo: '#2D1B26', forte: '#F5B3C8', texto: '#F9CEDB', linha: '#472A38' },
  },
};

/** Largura em que a navegação desce para a barra inferior e as colunas viram uma só. */
export const CELULAR = '760px';
/** Largura em que Investimentos e Relatórios cabem no topo. */
export const LARGO = '1000px';

/** Escala de espaço: --e1 a --e8. */
export const ESPACOS = ['4px', '8px', '12px', '16px', '24px', '32px', '44px', '56px'];

const TIPOGRAFIA = {
  '--f-titulo': '"Outfit", "Segoe UI", sans-serif',
  '--f-texto': '"Nunito", "Segoe UI", sans-serif',
  '--t-mini': '14px', '--t-corpo': '16px', '--t-destaque': '18px',
  '--t-h2': '22px', '--t-h1': '32px', '--t-livre': '76px',
};

const kebab = (nome) => nome.replace(/[A-Z]/g, (l) => `-${l.toLowerCase()}`);
const paraCss = (variaveis) => Object.entries(variaveis).map(([nome, valor]) => `${nome}: ${valor};`).join('\n');

/** Variáveis que não dependem do jeito: neutros e tons das pessoas. */
export const cssDoTema = (tema) => paraCss({
  ...Object.fromEntries(Object.entries(NEUTROS[tema]).map(([nome, valor]) => [`--${kebab(nome)}`, valor])),
  // Marca-texto atrás de letra clara tem de ser discreto; atrás de letra escura, pode brilhar.
  '--marca-texto': tema === 'claro' ? '0.75' : '0.32',
  ...Object.fromEntries(Object.entries(PESSOAS[tema]).flatMap(([tom, cores]) =>
    Object.entries(cores).map(([nome, valor]) => [`--p-${tom}-${nome}`, valor]))),
});

export const cssDoJeito = (jeito, tema) => paraCss({
  ...Object.fromEntries(Object.entries(JEITOS[jeito][tema]).map(([nome, valor]) => [`--${kebab(nome)}`, valor])),
  '--raio': JEITOS[jeito].raio,
  '--raio-menor': JEITOS[jeito].raioMenor,
  '--raio-maior': JEITOS[jeito].raioMaior,
});

export const cssFixo = () => paraCss({
  ...TIPOGRAFIA,
  ...Object.fromEntries(ESPACOS.map((valor, i) => [`--e${i + 1}`, valor])),
});

/**
 * Nomes antigos (`--dash-*`, `--btn-*`) apontando para os tokens: servem aos componentes que ainda não
 * foram migrados e são usados fora de uma página com `AppContainer`. Componente novo não os usa.
 */
export const cssLegado = () => paraCss({
  '--dash-shell': 'var(--fundo)', '--dash-surface': 'var(--superficie)', '--dash-surface-muted': 'var(--trilho)',
  '--dash-border': 'var(--linha)', '--dash-border-strong': 'var(--contorno)', '--dash-heading': 'var(--titulo)',
  '--dash-text': 'var(--texto)', '--dash-muted': 'var(--apagado)', '--dash-muted-strong': 'var(--texto)',
  '--dash-primary': 'var(--acao)', '--dash-primary-strong': 'var(--acao)', '--dash-primary-soft': 'var(--acao-suave)',
  '--dash-input-bg': 'var(--superficie)', '--dash-table-head': 'var(--trilho)', '--dash-shadow': 'var(--sombra)',
  '--dash-soft-shadow': 'none', '--dash-danger-soft': 'var(--acao-suave)', '--dash-danger-border': 'var(--linha)',
  '--dash-warn-text': 'var(--texto)', '--dash-warn-soft': 'var(--trilho)', '--dash-warn-border': 'var(--linha)',
  '--btn-bg': 'var(--acao)', '--btn-text': 'var(--acao-texto)', '--btn-border': 'transparent',
  '--btn-shadow': 'none', '--btn-hover-shadow': 'none',
});
