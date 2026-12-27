// Componente: MesNoPapel
// Responsabilidade: o mês do casal de exemplo em um cupom: categorias, total e quanto cada um pagou.
// Depende de: components/inicio (base, exemplo), dashboardUtils (fmtCurrency)

import React from 'react';
import styled from 'styled-components';
import { fmtCurrency } from '../dashboard/dashboardUtils';
import { aoRolar, Aviso, Largura, Numero } from './base';
import { ANA, BETO, MES } from './exemplo';

const Secao = styled.section`background: var(--areia); padding-block: var(--secao);`;
const Colunas = styled(Largura)`
  display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 430px); gap: clamp(40px, 8vw, 130px); align-items: center;
  @media (max-width: 900px) { grid-template-columns: minmax(0, 1fr); }
`;
const Texto = styled.div`
  display: grid; gap: var(--e5); max-width: 480px;
  h2 { font-size: clamp(36px, 5vw, 68px); letter-spacing: -0.03em; }
  ${aoRolar}
`;
const Entrada = styled.div`${aoRolar}`;
const Cupom = styled.div`
  /* A borda picotada do papel, embaixo. */
  --picote: conic-gradient(from -45deg at bottom, transparent, #000 1deg 89deg, transparent 90deg) 50% / 18px 100%;
  padding: 44px 34px 54px; background: var(--superficie); color: var(--titulo); transform: rotate(1.6deg); mask: var(--picote);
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
const somar = (valorDe) => MES.reduce((total, item) => total + valorDe(item), 0);

export default function MesNoPapel() {
  const [ana, beto] = [somar((i) => i.ana), somar((i) => i.beto)];
  return (
    <Secao aria-labelledby="papel">
      <Colunas>
        <Texto>
          <h2 id="papel">O mês inteiro cabe em um papel</h2>
          <p>Os dois veem o que foi gasto, com o quê e por quem. Dá para pôr um limite no mês, acompanhar as assinaturas e comparar com os meses anteriores.</p>
          <Aviso>Exemplo com nomes e valores inventados.</Aviso>
        </Texto>
        <Entrada>
          <Cupom>
            <h3>Março da casa</h3>
            <p>até o dia 18</p>
            <ul>
              {MES.map((i) => <Item key={i.categoria}>{i.categoria}<Numero>{fmtCurrency(i.ana + i.beto)}</Numero></Item>)}
              <Total>Juntos<Numero>{fmtCurrency(ana + beto)}</Numero></Total>
            </ul>
            <Divisao $ana={Math.round(ana)} $beto={Math.round(beto)}>
              <span>{ANA.curto} pagou <Numero>{fmtCurrency(ana)}</Numero></span>
              <span>{BETO.curto} pagou <Numero>{fmtCurrency(beto)}</Numero></span>
            </Divisao>
          </Cupom>
        </Entrada>
      </Colunas>
    </Secao>
  );
}
