// Componente: RegrasDaCasa
// Responsabilidade: o que os dois veem e o que só o dono controla. Cada frase é uma regra real do servidor
//   (EC-1 a EC-13, back/src/controllers/CLAUDE.md): mudou a regra, muda o texto.
//   Ao lado cresce uma planta, uma folha por regra.
// Depende de: components/inicio (base, cenas)

import React from 'react';
import styled, { css, keyframes } from 'styled-components';
import { EASE_CSS } from '../../motion/tokens';
import { aoMexer, Largura } from './base';
import { PlantaQueCresce } from './cenas';

const Secao = styled.section`padding-block: var(--secao);`;
const Colunas = styled(Largura)`
  display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.5fr); gap: clamp(36px, 7vw, 110px);
  @media (max-width: 900px) { grid-template-columns: minmax(0, 1fr); }
`;
const Lado = styled.div`
  display: grid; align-content: space-between; gap: var(--e6);
  h2 { font-size: clamp(36px, 5vw, 68px); letter-spacing: -0.03em; }
  > div { width: min(230px, 100%); }
  @media (max-width: 900px) { grid-template-columns: minmax(0, 1fr) 96px; align-items: end; > div { width: 96px; } }
`;
const salta = keyframes`35% { transform: translateY(-8px) rotate(-8deg); } 70% { transform: rotate(4deg); }`;
const abre = keyframes`from { transform: scaleX(0); } 45%, 70% { transform: none; } to { transform: scaleX(0); }`;
const Regra = styled.li`
  display: grid; grid-template-columns: 64px minmax(0, 1fr); padding: 26px 0; border-top: 1px solid var(--linha);
  position: relative;
  &::before { content: ''; position: absolute; inset: -2px 0 auto; height: 3px; background: var(--mistura-fina); transform: scaleX(0); transform-origin: left; }
  @media (prefers-reduced-motion: no-preference) { &[data-mexendo]::before { animation: ${abre} 1.1s ${EASE_CSS.inOut}; } }
  > span { justify-self: start; ${aoMexer(css`${salta} 0.8s ${EASE_CSS.inOut}`)} font: 400 42px / 1 var(--f-titulo); color: var(--contorno); }
  h3 { margin-bottom: 6px; font-size: clamp(22px, 2vw, 27px); letter-spacing: -0.01em; }
  @media (max-width: 600px) { grid-template-columns: 48px minmax(0, 1fr); }
`;

const REGRAS = [
  ['Aqui não tem conta escondida', 'As contas que vocês conectam aparecem para os dois, e os gastos também.'],
  ['Cada um cuida do que é seu', 'Cada um tem a própria senha. O outro pode acertar a categoria de um gasto seu, mas não pode editar nem excluir.'],
  ['Senha de banco fica com você', 'O Waltrix não pede. A autorização é feita no Meu Pluggy, e as chaves da conexão ficam cifradas.'],
  ['A porta abre pelos dois lados', 'Qualquer um pode sair da casa. Nada é apagado, e cada um fica com o que é seu.'],
];

export default function RegrasDaCasa() {
  return (
    <Secao aria-labelledby="regras">
      <Colunas>
        <Lado data-cena="cover"><h2 id="regras">Regras da casa</h2><div data-mexe><PlantaQueCresce /></div></Lado>
        <ol>
          {REGRAS.map(([titulo, texto], i) => (
            <Regra key={titulo} data-cena="cover" data-mexe>
              <span aria-hidden="true">{i + 1}</span><div data-entra="sobe" data-de="0.02" data-ate="0.24"><h3>{titulo}</h3><p>{texto}</p></div>
            </Regra>
          ))}
        </ol>
      </Colunas>
    </Secao>
  );
}
