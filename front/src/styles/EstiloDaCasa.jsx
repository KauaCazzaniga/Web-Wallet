// Componente: EstiloDaCasa
// Responsabilidade: aplica a cor da casa (EC-14), ou a prévia dela, por cima dos tokens, em todas as telas: as de
//   dentro, as de fora, a espera e a de erro. Sem cor escolhida não publica nada, e o site é o original.
// Depende de: styles/paleta, EspacoContext, ThemeContext, react-router-dom, styled-components

import React, { useContext, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { createGlobalStyle } from 'styled-components';
import { useCorDaCasa } from '../contexts/EspacoContext';
import { ThemeContext } from '../contexts/ThemeContext';
import { cssDaPaleta, paletaDaCasa } from './paleta';

// O seletor repetido passa na frente de `:root[data-tema][data-jeito]` sem `!important`, como em EstiloPublico.
const Variaveis = createGlobalStyle`
  :root:root:root:root { ${(p) => p.$css.claro} }
  :root:root:root:root[data-tema='escuro'] { ${(p) => p.$css.escuro} }
`;

export default function EstiloDaCasa() {
  const { corNoSite } = useCorDaCasa();
  const { isDark } = useContext(ThemeContext);
  const { pathname } = useLocation();
  const paleta = useMemo(() => paletaDaCasa(corNoSite), [corNoSite]);
  const css = useMemo(() => paleta && cssDaPaleta(paleta), [paleta]);
  if (!css) return null;
  return (
    <>
      <Variaveis $css={css} />
      {/* A barra do navegador e do app instalado acompanha o fundo. Na página inicial, quem a define é EstiloPublico. */}
      {pathname !== '/' && <meta name="theme-color" content={paleta[isDark ? 'escuro' : 'claro'].fundo} />}
    </>
  );
}
