// Componente: EstiloPublico
// Responsabilidade: a página inicial sempre clara: bege, ou na cor da casa guardada neste aparelho (EC-14). Enquanto
//   está montado, vence o tema, o jeito e o EstiloDaCasa no <html> (fundo ao puxar a tela, barra de rolagem, foco)
//   sem mudar `data-tema` nem a preferência salva. Define também a cor da barra do navegador.
// Depende de: styles/tokens, styles/paleta, EspacoContext, styled-components

import React, { useMemo } from 'react';
import { createGlobalStyle } from 'styled-components';
import { useCorDaCasa } from '../contexts/EspacoContext';
import { cssDaPaletaPublica, paletaPublica } from './paleta';
import { PUBLICO, cssDoPublico } from './tokens';

// O seletor repetido passa na frente de `:root[data-tema][data-jeito]` e do de EstiloDaCasa sem `!important`.
const Variaveis = createGlobalStyle`
  :root:root:root:root:root:root {
    ${(p) => p.$css}
    color-scheme: light;
    background: var(--fundo);
    scroll-padding-top: 88px;
  }
  @media (prefers-reduced-motion: reduce) { :root:root { scroll-behavior: auto; } }
`;

export default function EstiloPublico() {
  const { corNoSite } = useCorDaCasa();
  const paleta = useMemo(() => paletaPublica(corNoSite), [corNoSite]);
  const css = useMemo(() => (paleta ? cssDaPaletaPublica(paleta) : cssDoPublico()), [paleta]);
  return (
    <>
      <Variaveis $css={css} />
      <meta name="theme-color" content={(paleta || PUBLICO.claro).fundo} />
    </>
  );
}
