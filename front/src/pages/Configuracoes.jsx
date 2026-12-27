// Página: Configuracoes (rota /configuracoes)
// Responsabilidade: conta e senha, aparência, baixar os dados e categorias. Cada assunto é um painel de
//   components/ajustes. Limites ficam em Mês; cor, formato, bancos e convite, em Nossa casa.
// Depende de: components/ajustes, components/base

import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import styled from 'styled-components';
import Aparencia from '../components/ajustes/Aparencia';
import CategoriasDaCasa from '../components/ajustes/CategoriasDaCasa';
import ContaESenha from '../components/ajustes/ContaESenha';
import Exportar from '../components/ajustes/Exportar';
import Casca from '../components/base/Casca';
import { TituloTela } from '../components/base/Texto';

const Topo = styled.div`padding: 28px 0 var(--e5);`;
const Colunas = styled.div`
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; align-items: start;
  > div { display: grid; gap: 20px; }
  h2 { scroll-margin-top: var(--e5); }
  h2:focus { outline: none; }
  @media (max-width: 860px) { grid-template-columns: minmax(0, 1fr); }
`;

export default function Configuracoes() {
  const { hash } = useLocation();
  // Quem chega por um link para uma seção (Relatórios → "Baixar em planilha") já começa nela.
  useEffect(() => {
    const secao = hash && document.getElementById(hash.slice(1));
    if (!secao) return;
    secao.focus({ preventScroll: true });
    secao.scrollIntoView({ block: 'start' });
  }, [hash]);

  return (
    <Casca titulo="Configurações">
      <Topo><TituloTela>Configurações</TituloTela></Topo>
      <Colunas>
        <div><ContaESenha /><Aparencia /></div>
        <div><Exportar /><CategoriasDaCasa /></div>
      </Colunas>
    </Casca>
  );
}
