// Componente: Texto
// Responsabilidade: os papéis de texto do sistema: título de tela, título de seção, nota e valor.
// Depende de: tokens (variáveis CSS)

import styled from 'styled-components';

export const TituloTela = styled.h1`
  margin: 0; font: 500 var(--t-h1) / 1.2 var(--f-titulo); color: var(--titulo); text-wrap: balance;
`;
export const TituloSecao = styled.h2`
  margin: 0; font: 500 var(--t-h2) / 1.25 var(--f-titulo); color: var(--titulo);
`;
export const Nota = styled.p`
  margin: 0; font-size: var(--t-mini); line-height: 1.5; color: var(--apagado); max-width: 70ch; text-wrap: pretty;
`;
/** Erro de um formulário. Usar com `role="alert"`. */
export const Erro = styled.p`
  margin: var(--e2) 0 0; font-size: var(--t-mini); font-weight: 700; line-height: 1.5; color: var(--negativo);
`;
/** Dinheiro e nomes em destaque. Nunca quebra no meio do valor. */
export const Valor = styled.span`
  font-family: var(--f-titulo); font-weight: 500; color: var(--titulo); white-space: nowrap;
`;
/** Lido só por leitor de tela. */
export const SoLeitor = styled.span`
  position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden;
  clip-path: inset(50%); white-space: nowrap; border: 0;
`;
