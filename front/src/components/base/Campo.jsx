// Componente: Campo
// Responsabilidade: rótulo, controle, dica e erro ligados entre si. O controle é o filho: recebe `id`,
//   `aria-describedby` e `aria-invalid` daqui.
// Depende de: tokens (variáveis CSS)

import React, { cloneElement, useId } from 'react';
import styled from 'styled-components';

const Grupo = styled.div`
  display: grid; gap: 6px; min-width: 0;
  label { font-weight: 700; color: var(--titulo); }
  input, select, textarea {
    width: 100%; min-width: 0; min-height: 48px; padding: 10px 14px; border: 1px solid var(--contorno);
    border-radius: var(--raio-menor); background: var(--superficie); color: var(--titulo);
    font: 400 var(--t-corpo) / 1.4 var(--f-texto); transition: border-color 160ms, box-shadow 160ms;
  }
  &:focus-within label { color: var(--acao); }
  @media (hover: hover) { :is(input, select, textarea):hover:not(:disabled):not([aria-invalid='true']) { border-color: var(--acao); box-shadow: 0 0 0 3px var(--acao-suave); } }
  textarea { resize: vertical; }
  [aria-invalid='true'] { border-color: var(--negativo); box-shadow: inset 0 0 0 1px var(--negativo); }
`;
const Dica = styled.span`font-size: var(--t-mini); line-height: 1.5; color: var(--apagado);`;
const Erro = styled.span`font-size: var(--t-mini); line-height: 1.5; font-weight: 700; color: var(--negativo);`;

export default function Campo({ rotulo, dica, erro, children }) {
  const id = useId();
  const descricao = [dica && `${id}-dica`, erro && `${id}-erro`].filter(Boolean).join(' ') || undefined;
  return (
    <Grupo>
      <label htmlFor={id}>{rotulo}</label>
      {cloneElement(children, { id, 'aria-describedby': descricao, 'aria-invalid': erro ? true : undefined })}
      {dica && <Dica id={`${id}-dica`}>{dica}</Dica>}
      {erro && <Erro id={`${id}-erro`} role="alert">{erro}</Erro>}
    </Grupo>
  );
}
