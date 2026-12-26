// Componente: AvisoFalha
// Responsabilidade: diz que uma carga falhou e oferece "Tentar de novo". Substitui o conteúdo quando
//   não há nada carregado e acompanha os últimos dados quando há. Nunca mostrar zero no lugar dele.
// Depende de: styled-components, lucide-react. Herda a cor do texto: serve às quatro páginas.

import React from 'react';
import styled from 'styled-components';
import { AlertTriangle } from 'lucide-react';

const Caixa = styled.div`
  display: flex; align-items: center; flex-wrap: wrap; gap: 0.65rem 0.9rem;
  padding: 0.85rem 1rem; border-radius: 0.75rem;
  border: 1px solid color-mix(in srgb, currentColor 28%, transparent);
  background: color-mix(in srgb, currentColor 6%, transparent);
  color: inherit; font-size: 0.875rem; line-height: 1.5;
  svg { flex-shrink: 0; }
  p { flex: 1; min-width: 12rem; margin: 0; }
`;
const Botao = styled.button`
  min-height: 2.75rem; padding: 0.5rem 1rem; border-radius: 0.625rem;
  border: 1px solid currentColor; background: transparent; color: inherit;
  font: inherit; font-weight: 700; cursor: pointer;
  &:disabled { opacity: 0.6; cursor: wait; }
`;

/**
 * @param {object}    props
 * @param {ReactNode} props.children    - o que falhou e o que a pessoa está vendo
 * @param {Function}  props.onTentar
 * @param {boolean}  [props.tentando]
 */
export default function AvisoFalha({ children, onTentar, tentando = false }) {
  return (
    <Caixa role="alert">
      <AlertTriangle size={18} aria-hidden="true" />
      <p>{children}</p>
      <Botao type="button" onClick={onTentar} disabled={tentando}>
        {tentando ? 'Tentando…' : 'Tentar de novo'}
      </Botao>
    </Caixa>
  );
}
