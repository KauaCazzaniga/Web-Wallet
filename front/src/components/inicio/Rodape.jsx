// Componente: Rodape (página inicial)
// Responsabilidade: a assinatura da marca e o lembrete de que o cadastro é por convite.
// Depende de: components/inicio/base

import React from 'react';
import styled from 'styled-components';
import { Largura } from './base';

const Faixa = styled.footer`padding: var(--e5) 0 var(--e6); font-size: 15px; color: var(--apagado);`;
const Linha = styled(Largura)`
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--e2) var(--e5);
  padding-top: var(--e4); border-top: 1px solid var(--linha);
`;

export default function Rodape() {
  return <Faixa><Linha><span>Waltrix, o dinheiro da casa visto pelos dois.</span><span>O cadastro é por convite.</span></Linha></Faixa>;
}
