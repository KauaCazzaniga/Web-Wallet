// Componente: EstiloPublico
// Responsabilidade: a página pública sempre clara e bege. Enquanto está montado, vence o tema e o jeito do
//   <html> (fundo ao puxar a tela, barra de rolagem, foco) sem mudar `data-tema` nem a preferência salva.
// Depende de: styles/tokens, styled-components

import { createGlobalStyle } from 'styled-components';
import { cssDoPublico } from './tokens';

// O seletor repetido passa na frente de `:root[data-tema][data-jeito]` sem `!important`.
const EstiloPublico = createGlobalStyle`
  :root:root:root:root {
    ${cssDoPublico()}
    color-scheme: light;
    background: var(--fundo);
    scroll-padding-top: 88px;
  }
  @media (prefers-reduced-motion: reduce) { :root:root { scroll-behavior: auto; } }
`;

export default EstiloPublico;
