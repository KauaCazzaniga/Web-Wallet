// Componente: EstiloGlobal
// Responsabilidade: publica os tokens como variáveis CSS no <html>, conforme `data-tema` (claro|escuro,
//   de ThemeContext) e `data-jeito` (azul|rosa, de EspacoContext).
// Depende de: styles/tokens, styled-components

import { createGlobalStyle } from 'styled-components';
import { cssDoJeito, cssDoTema, cssFixo, cssLegado } from './tokens';

const EstiloGlobal = createGlobalStyle`
  :root {
    ${cssFixo()}
    ${cssLegado()}
    ${cssDoTema('claro')}
    ${cssDoJeito('azul', 'claro')}
    color-scheme: light;
  }
  :root[data-jeito='rosa'] { ${cssDoJeito('rosa', 'claro')} }
  :root[data-tema='escuro'] {
    ${cssDoTema('escuro')}
    ${cssDoJeito('azul', 'escuro')}
    color-scheme: dark;
  }
  :root[data-tema='escuro'][data-jeito='rosa'] { ${cssDoJeito('rosa', 'escuro')} }

  @media (max-width: 760px) {
    :root { --t-h1: 27px; --t-livre: 60px; }
  }

  body { background: var(--fundo); color: var(--texto); }
  :where(#conteudo, [role='dialog']) p { margin: 0; }
`;

export default EstiloGlobal;
