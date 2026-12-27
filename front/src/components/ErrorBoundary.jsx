// Componente: ErrorBoundary
// Responsabilidade: trocar a tela em branco de um erro inesperado por uma explicação e uma saída.
// Depende de: React (Component), components/base

import React from 'react';
import styled from 'styled-components';
import Botao from './base/Botao';
import { TituloTela } from './base/Texto';

const Fundo = styled.main`
  display: grid; align-content: center; justify-items: center; gap: var(--e4); min-height: 100vh; padding: var(--e5) 18px;
  background: var(--fundo); color: var(--texto); font: 400 var(--t-corpo) / 1.5 var(--f-texto); text-align: center;
  p { margin: 0; max-width: 46ch; }
`;

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary] Erro capturado:', error, info);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <Fundo role="alert">
        <TituloTela>Esta tela parou de funcionar</TituloTela>
        <p>O que já estava gravado continua salvo. Recarregue a página para voltar.</p>
        <Botao $variante="principal" onClick={() => window.location.reload()}>Recarregar a página</Botao>
      </Fundo>
    );
  }
}
