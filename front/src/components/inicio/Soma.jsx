// Componente: Soma
// Responsabilidade: o mês do casal nos dois círculos: o que é da casa no meio, o de cada um do seu lado. Na cena
//   presa, só os textos (os círculos são os pires da mesa); fora dela, o bloco inteiro, já pronto.
// Depende de: components/inicio (base, Discos, exemplo)

import React from 'react';
import styled, { css } from 'styled-components';
import { Aviso, Conta, Largura } from './base';
import Discos from './Discos';
import { PARTES } from './exemplo';

const Painel = styled(Largura)`
  position: relative; z-index: 2; text-align: center; pointer-events: none;
  ${(p) => (p.$prende ? css`position: absolute; inset: 72px 0 0; margin-inline: auto;` : css`padding-block: var(--secao); display: grid; justify-items: center; gap: var(--e6);`)}
  h2 { font-size: clamp(30px, min(4.4vw, 7.4svh), 60px); ${(p) => p.$prende && css`padding-top: clamp(16px, 4svh, 44px);`} }
`;
const Partes = styled.div`
  position: ${(p) => (p.$prende ? 'absolute' : 'relative')}; left: 0; right: 0; height: 0;
  ${(p) => (p.$prende ? css`top: calc(50svh - 72px + var(--fy));` : css`width: 100%; height: var(--disco); > * { margin-top: calc(var(--disco) / 2); }`)}
  > p { position: absolute; z-index: 1; display: grid; transform: translateY(-50%); line-height: 1.35; color: var(--texto); }
  > p > span:last-child { font-size: clamp(22px, 2.2vw, 32px); }
  > .casa { left: 0; right: 0; color: var(--titulo); font-weight: 700; > span:last-child { font-size: calc(var(--disco) * 0.105); } }
  > .ana { right: calc(50% + var(--disco) * 0.625 + 28px); text-align: right; }
  > .beto { left: calc(50% + var(--disco) * 0.625 + 28px); text-align: left; }
  @media (max-width: 900px) {
    > .ana, > .beto { margin-top: calc(var(--disco) / 2 + 42px); }
    ${(p) => !p.$prende && css`margin-bottom: 64px; > .ana, > .beto { margin-top: calc(var(--disco) + 42px); }`}
    > .ana { left: 0; right: 50%; text-align: center; } > .beto { left: 50%; right: 0; text-align: center; }
  }
`;
const Parados = styled(Discos)`&& { left: 50%; top: calc(var(--disco) / 2); margin-top: calc(var(--disco) / -2); --ax: -12.5%; --ay: 0%; }`;
const Legenda = styled.div`
  max-width: 46ch; margin-inline: auto; text-wrap: balance; > p { text-wrap: inherit; }
  ${(p) => p.$prende && css`position: absolute; left: 20px; right: 20px; top: calc(50svh - 72px + var(--fy) + var(--disco) / 2 + 24px);`}
  @media (max-width: 900px) { ${(p) => p.$prende && css`margin-top: 84px;`} }
`;

/** @param {{ prende?: boolean, conta: { de: number, ate: number } }} props - trecho em que os valores contam */
export default function Soma({ prende = false, conta }) {
  return (
    <Painel $prende={prende}>
      <h2>Março, na mesma mesa</h2>
      <Partes $prende={prende}>
        {!prende && <Parados />}
        <p className="casa" data-parte>Contas da casa <Conta valor={PARTES.casa} {...conta} /></p>
        <p className="ana" data-parte>Só da Ana <Conta valor={PARTES.ana} {...conta} /></p>
        <p className="beto" data-parte>Só do Beto <Conta valor={PARTES.beto} {...conta} /></p>
      </Partes>
      <Legenda $prende={prende} data-legenda>
        <p>O que é da casa fica no meio. O resto continua sendo de quem gastou.</p>
        <Aviso>Exemplo com nomes e valores inventados.</Aviso>
      </Legenda>
    </Painel>
  );
}
