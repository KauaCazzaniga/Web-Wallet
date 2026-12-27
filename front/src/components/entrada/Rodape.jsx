import styled from 'styled-components';

/** Links e botões de texto no fim da tela. */
const Rodape = styled.div`
  display: grid; justify-items: start; gap: var(--e1); padding-top: var(--e3); border-top: 1px solid var(--linha);
  p { padding: var(--e2) 0; }
  a, button { padding-inline: 0; }
`;

export default Rodape;
