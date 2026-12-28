// Componente: Marcar
// Responsabilidade: caixa de marcar com o rótulo ao lado. O filho é um <input type="checkbox"> e o texto.
// Depende de: tokens (variáveis CSS), motion/tokens

import styled from 'styled-components';
import { DUR_CSS, EASE_CSS } from '../../motion/tokens';

const Marcar = styled.label`
  display: inline-flex; align-items: center; gap: var(--e2); min-height: 44px; cursor: pointer; font-size: var(--t-mini); color: var(--titulo);
  input {
    appearance: none; flex: none; display: grid; place-items: center; width: 24px; height: 24px; margin: 3px 4px 3px 0; border: 2px solid var(--contorno);
    border-radius: 8px; background: var(--superficie); cursor: pointer; transition: background ${DUR_CSS.fast}, border-color ${DUR_CSS.fast};
  }
  input::before {
    content: ''; width: 14px; height: 14px; background: var(--acao-texto); transform: scale(0) rotate(-20deg);
    clip-path: polygon(14% 47%, 4% 58%, 40% 92%, 97% 22%, 85% 12%, 39% 69%); transition: transform ${DUR_CSS.base} ${EASE_CSS.mola};
  }
  input:checked { background: var(--acao); border-color: var(--acao); }
  input:checked::before { transform: none; }
  input:disabled { opacity: 0.6; }
  @media (hover: hover) { &:hover input:not(:disabled) { border-color: var(--acao); box-shadow: 0 0 0 4px var(--realce, var(--acao-suave)); } }
  @media (prefers-reduced-motion: reduce) { input, input::before { transition: none; } }
  @media (forced-colors: active) { input { appearance: auto; } input::before { display: none; } }
`;

export default Marcar;
