// Componente: Moldura
// Responsabilidade: a moldura das telas de fora do app (entrar, criar conta, código, senha e convite):
//   a marca, os dois círculos do Encontro e um painel com o conteúdo. Define o título da aba.
// Depende de: components/base, motion/tokens, tokens (variáveis CSS)

import React, { useEffect } from 'react';
import styled, { keyframes } from 'styled-components';
import Painel from '../base/Painel';
import { DUR_CSS, EASE_CSS } from '../../motion/tokens';

const daEsquerda = keyframes`from { transform: translateX(-40px); opacity: 0; }`;
const daDireita = keyframes`from { transform: translateX(40px); opacity: 0; }`;

const Fundo = styled.div`
  display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: center; gap: var(--e8);
  min-height: 100vh; padding: var(--e6) max(32px, calc((100vw - 1120px) / 2));
  color: var(--texto); font: 400 var(--t-corpo) / 1.5 var(--f-texto);
  /* Os mesmos dois clarões da Casca. */
  background:
    radial-gradient(46rem 26rem at 100% -4rem, var(--p-rosa-fundo), transparent 72%),
    radial-gradient(46rem 26rem at 0 -4rem, var(--p-azul-fundo), transparent 72%), var(--fundo);
  ::selection { background: var(--acao); color: var(--acao-texto); }
  @media (max-width: 900px) {
    grid-template-columns: minmax(0, 1fr); align-content: center; justify-items: center; gap: var(--e5); padding: var(--e5) 18px;
  }
`;
const Marca = styled.div`
  display: grid; justify-items: center; gap: var(--e4); text-align: center;
  span { font: 600 40px / 1 var(--f-titulo); color: var(--titulo); }
  /* O ponto da marca, como na navegação. */
  span::after {
    content: ''; display: inline-block; width: 0.32em; height: 0.32em; margin-left: 0.14em; border-radius: 50%; background: var(--mistura-fina);
  }
  p { margin: 0; font-size: var(--t-destaque); max-width: 26ch; text-wrap: balance; }
  @media (max-width: 900px) { gap: var(--e2); span { font-size: 26px; } p { display: none; } }
`;
const Circulos = styled.svg`
  display: block; width: min(380px, 100%); height: auto; overflow: visible;
  .a { fill: var(--p-azul-vivo); animation: ${daEsquerda} 0.7s ${EASE_CSS.out} both; }
  .b { fill: var(--p-rosa-vivo); animation: ${daDireita} 0.7s ${EASE_CSS.out} both; }
  .casa { fill: url(#encontro-da-marca); animation: ${keyframes`from { opacity: 0; }`} ${DUR_CSS.slow} 0.45s both; }
  @media (max-width: 900px) { width: 116px; }
  @media (prefers-reduced-motion: reduce) { .a, .b, .casa { animation: none; } }
`;
const Conteudo = styled(Painel).attrs({ as: 'main', id: 'conteudo' })`
  display: grid; gap: var(--e4); width: min(480px, 100%); padding: var(--e6); border-radius: var(--raio-maior);
  p { margin: 0; overflow-wrap: anywhere; }
  form { display: grid; gap: var(--e4); }
  form > button[type='submit'] { min-height: 48px; }
  @media (max-width: 900px) { padding: var(--e5) 22px; }
`;
// Dois círculos de raio 100, com os centros a 110 de distância; a interseção é o arco entre eles.
const INTERSECAO = 'M155 16.5a100 100 0 0 1 0 167a100 100 0 0 1 0 -167Z';

/** @param {{ titulo: string }} props - título da aba */
export default function Moldura({ titulo, children }) {
  useEffect(() => { document.title = `${titulo} · Waltrix`; }, [titulo]);
  return (
    <Fundo>
      <Marca>
        <Circulos viewBox="0 0 310 200" aria-hidden="true">
          <linearGradient id="encontro-da-marca">
            <stop offset="0.1" stopColor="var(--p-azul-fundo)" /><stop offset="0.5" stopColor="var(--superficie)" /><stop offset="0.9" stopColor="var(--p-rosa-fundo)" />
          </linearGradient>
          <circle className="a" cx="100" cy="100" r="100" />
          <circle className="b" cx="210" cy="100" r="100" />
          <path className="casa" d={INTERSECAO} />
        </Circulos>
        <span>Waltrix</span>
        <p>O dinheiro da casa, visto pelos dois.</p>
      </Marca>
      <Conteudo>{children}</Conteudo>
    </Fundo>
  );
}
