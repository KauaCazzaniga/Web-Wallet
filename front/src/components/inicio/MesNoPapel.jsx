// Componente: MesNoPapel
// Responsabilidade: o mês do casal de exemplo em um cupom: categorias, total e quanto cada um pagou. O papel sai
//   da fenda com a rolagem, os totais contam até o valor final, e ele inclina com o mouse.
// Depende de: components/inicio (base, exemplo)

import React from 'react';
import styled from 'styled-components';
import { EASE_CSS } from '../../motion/tokens';
import { Aviso, Conta, Largura, Numero } from './base';
import { ANA, BETO, JUNTOS, MES, PAGOU } from './exemplo';

const Secao = styled.section`background: var(--areia); padding-block: var(--secao);`;
const Colunas = styled(Largura)`
  display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 430px); gap: clamp(40px, 8vw, 130px); align-items: center;
  @media (max-width: 900px) { grid-template-columns: minmax(0, 1fr); }
`;
const Texto = styled.div`
  display: grid; gap: var(--e5); max-width: 480px;
  h2 { font-size: clamp(36px, 5vw, 68px); letter-spacing: -0.03em; }
`;
/* A inclinação é do conjunto; o recorte por onde o papel sai fica dentro dela, sempre reto. */
const Impressora = styled.div`
  transform: perspective(1100px) rotateX(calc(var(--my, 0) * -9deg)) rotateY(calc(var(--mx, 0) * 14deg)) rotate(1.6deg);
  transition: transform 0.4s ${EASE_CSS.out};
  @media (max-width: 600px) { transform: rotate(0.8deg); }
`;
const Fenda = styled.i`
  display: block; position: relative; z-index: 1; height: 16px; margin: 0 -12px -8px; border-radius: 8px; background: var(--cafe-com-leite);
  &::after { content: ''; position: absolute; inset: 5px 10px 6px; border-radius: 3px; background: var(--cafe); }
`;
const Saida = styled.div`overflow: hidden; overflow: clip;`;
const Cupom = styled.div`
  /* A borda picotada do papel, embaixo. */
  --picote: conic-gradient(from -45deg at bottom, transparent, #000 1deg 89deg, transparent 90deg) 50% / 18px 100%;
  padding: 44px 34px 54px; background: var(--superficie); color: var(--titulo); mask: var(--picote);
  h3 { font-size: 27px; text-align: center; }
  > p { margin: 4px 0 22px; font-size: 15px; text-align: center; color: var(--apagado); }
  @media (max-width: 600px) { padding-inline: 22px; }
`;
const Item = styled.li`
  display: flex; align-items: baseline; gap: 8px; padding: 9px 0;
  &::before { content: ''; order: 1; flex: 1; border-bottom: 2px dotted var(--linha); }
  ${Numero} { order: 2; font-size: 18px; }
`;
const Total = styled(Item)`
  margin-top: 12px; padding-top: 16px; border-top: 1px solid var(--contorno); font-weight: 700;
  &::before { border: 0; }
  ${Numero} { font-size: 27px; }
`;
const Divisao = styled.div`
  display: grid; grid-template-columns: ${(p) => p.$ana}fr ${(p) => p.$beto}fr; gap: 3px; margin-top: 18px; font-size: 15px; line-height: 1.3;
  > span { padding: 10px 12px; border-radius: 8px 2px 2px 8px; background: var(--p-azul-vivo); }
  > span + span { border-radius: 2px 8px 8px 2px; background: var(--p-rosa-vivo); text-align: right; }
  ${Numero} { display: block; font-size: 17px; }
`;

export default function MesNoPapel() {
  return (
    <Secao aria-labelledby="papel">
      <Colunas>
        <Texto data-cena="cover">
          <h2 id="papel" data-entra="sobe" data-ate="0.28">O mês inteiro cabe em um papel</h2>
          <p data-entra="sobe" data-de="0.1">Os dois veem o que foi gasto, com o quê e por quem. Dá para pôr um limite no mês, acompanhar as assinaturas e comparar com os meses anteriores.</p>
          <Aviso>Exemplo com nomes e valores inventados.</Aviso>
        </Texto>
        <div data-cena="cover" data-fundo><Impressora><Fenda /><Saida><div data-entra="imprime" data-de="0.1" data-ate="0.46">
          <Cupom>
            <h3>Março da casa</h3>
            <p>até o dia 18</p>
            <ul>
              {MES.map((i) => <Item key={i.categoria}>{i.categoria}<Conta valor={i.ana + i.beto} de="0.2" ate="0.42" /></Item>)}
              <Total>Juntos<Conta valor={JUNTOS} de="0.2" ate="0.5" /></Total>
            </ul>
            <Divisao $ana={Math.round(PAGOU.ana)} $beto={Math.round(PAGOU.beto)}>
              <span>{ANA.curto} pagou <Conta valor={PAGOU.ana} de="0.16" ate="0.44" /></span>
              <span>{BETO.curto} pagou <Conta valor={PAGOU.beto} de="0.16" ate="0.44" /></span>
            </Divisao>
          </Cupom>
        </div></Saida></Impressora></div>
      </Colunas>
    </Secao>
  );
}
