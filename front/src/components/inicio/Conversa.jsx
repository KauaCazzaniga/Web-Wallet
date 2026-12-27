// Componente: Conversa
// Responsabilidade: três perguntas do dia a dia, em letra grande, cada uma com a resposta que o app dá.
// Depende de: components/inicio (base, exemplo), components/base/Avatar, dashboardUtils (fmtCurrency)

import React from 'react';
import styled from 'styled-components';
import Avatar from '../base/Avatar';
import { fmtCurrency } from '../dashboard/dashboardUtils';
import { aoRolar, Largura, Numero } from './base';
import { ANA, BETO, MERCADO, PIX, RESTA_EM_LAZER } from './exemplo';

const Secao = styled.section`background: var(--superficie); padding-block: var(--secao);`;
const Titulo = styled.h2`font-size: 22px; letter-spacing: 0; color: var(--texto); margin-bottom: var(--e6);`;
const Fala = styled.div`
  display: grid; gap: 18px; padding-block: clamp(30px, 4.4vw, 60px); justify-items: ${(p) => (p.$direita ? 'end' : 'start')};
  ${aoRolar}
`;
const Pergunta = styled.blockquote`
  display: flex; flex-direction: ${(p) => (p.$direita ? 'row-reverse' : 'row')}; align-items: flex-start; gap: 18px; margin: 0; max-width: 15ch;
  font: 500 clamp(33px, 5.4vw, 76px) / 1.04 var(--f-titulo); letter-spacing: -0.03em; color: var(--titulo);
  text-align: ${(p) => (p.$direita ? 'right' : 'left')}; text-wrap: balance;
  > [role='img'] { width: 44px; height: 44px; margin-top: 5px; font-size: 18px; letter-spacing: 0; }
  @media (min-width: 901px) { > [role='img'] { margin-top: 9px; } }
  @media (max-width: 600px) { gap: 12px; > [role='img'] { width: 36px; height: 36px; font-size: 15px; margin-top: 2px; } }
`;
const Resposta = styled.div`
  display: flex; align-items: center; gap: 16px; width: min(500px, 100% - 62px); padding: 18px 0; line-height: 1.35;
  margin: ${(p) => (p.$direita ? '0 62px 0 0' : '0 0 0 62px')}; border-top: 2px solid; border-image: var(--mistura-fina) 1;
  b { display: block; }
  ${Numero} { margin-left: auto; font-size: clamp(20px, 2vw, 26px); }
  @media (max-width: 600px) { width: 100%; margin: 0; }
`;

const FALAS = [
  { quem: ANA, pergunta: 'Quem foi ao mercado?', dono: BETO, resposta: 'Mercado', detalhe: 'Beto, 7 de março', valor: MERCADO },
  { quem: BETO, pergunta: 'Dá para um cinema na sexta?', resposta: 'Dá, sim', detalhe: 'O que resta em Lazer este mês', valor: RESTA_EM_LAZER },
  { quem: ANA, pergunta: 'E aquele Pix que eu te mandei?', resposta: 'Ficou entre vocês', detalhe: 'Com os bancos dos dois conectados, não conta como gasto nem receita', valor: PIX },
];

export default function Conversa() {
  return (
    <Secao aria-labelledby="conversa">
      <Largura>
        <Titulo id="conversa">As perguntas de sempre, com a resposta na mesa</Titulo>
        {FALAS.map(({ quem, pergunta, dono, resposta, detalhe, valor }) => {
          const direita = quem === BETO;
          return (
            <Fala key={pergunta} $direita={direita}>
              <Pergunta $direita={direita}><Avatar pessoa={quem} /><span>{pergunta}</span></Pergunta>
              <Resposta $direita={direita}>
                {dono && <Avatar pessoa={dono} decorativo />}
                <p><b>{resposta}</b>{detalhe}</p>
                <Numero>{fmtCurrency(valor)}</Numero>
              </Resposta>
            </Fala>
          );
        })}
      </Largura>
    </Secao>
  );
}
