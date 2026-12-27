// Componente: Painel
// Responsabilidade: agrupar um assunto com superfície própria. `$pessoa` pinta com a cor dela.
//   Não aninhar um painel em outro: dentro dele, separar com linha ou espaço.
// Depende de: tokens (variáveis CSS), utils/pessoas

import styled, { css } from 'styled-components';
import { corDe } from '../../utils/pessoas';

const Painel = styled.section`
  border-radius: var(--raio); padding: var(--e5); background: var(--superficie);
  box-shadow: inset 0 0 0 1px var(--linha);
  ${(p) => p.$pessoa && css`
    background: ${corDe(p.$pessoa, 'fundo')}; box-shadow: none; --realce: color-mix(in srgb, var(--superficie) 62%, transparent); --linha: ${corDe(p.$pessoa, 'linha')};
  `}
  @media (max-width: 760px) { padding: 18px; }
`;

export default Painel;
