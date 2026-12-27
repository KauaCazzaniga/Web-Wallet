// Página: Assinaturas (rota /assinaturas)
// Responsabilidade: abrigar o painel de assinaturas, que saiu do Dashboard. O visual é da etapa 5.
// Depende de: components/SubscriptionPanel, components/base

import React from 'react';
import styled from 'styled-components';
import Casca from '../components/base/Casca';
import { TituloTela } from '../components/base/Texto';
import SubscriptionPanel from '../components/SubscriptionPanel';
import { useAviso } from '../contexts/AvisoContext';

const Topo = styled.div`padding: 28px 0 var(--e5); > p { max-width: 60ch; margin-top: 6px; }`;

export default function Assinaturas() {
  const { notify } = useAviso();
  return (
    <Casca titulo="Assinaturas">
      <Topo>
        <TituloTela>Assinaturas</TituloTela>
        <p>O que se repete todo mês ou todo ano. As que ainda não caíram já saem do valor que dá para gastar.</p>
      </Topo>
      <SubscriptionPanel notify={notify} sempreAberto />
    </Casca>
  );
}
