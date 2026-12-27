// Componente: Conversa
// Responsabilidade: três perguntas do dia a dia, em letra grande, cada uma com a resposta que o app dá. Com a
//   rolagem, a pergunta chega, alguém digita e a resposta aparece.
// Depende de: components/inicio (base, cenas, exemplo), components/base/Avatar, dashboardUtils (fmtCurrency)

import React from 'react';
import styled, { css, keyframes } from 'styled-components';
import Avatar from '../base/Avatar';
import { EASE_CSS } from '../../motion/tokens';
import { aoMexer, camada, Conta, Largura, Numero } from './base';
import { DuasEntradas, ListaDeMercado, PixEntreVoces } from './cenas';
import { ANA, BETO, MERCADO, PIX, RESTA_EM_LAZER } from './exemplo';

const Secao = styled.section`background: var(--superficie); padding-block: var(--secao);`;
const Titulo = styled.h2`font-size: 22px; letter-spacing: 0; color: var(--texto); margin-bottom: var(--e6);`;
const Fala = styled.div`
  display: grid; grid-template-columns: ${(p) => (p.$direita ? 'minmax(0, 1fr) minmax(0, 2.6fr)' : 'minmax(0, 2.6fr) minmax(0, 1fr)')};
  gap: 18px clamp(24px, 6vw, 90px); align-items: center; padding-block: clamp(26px, 4vw, 54px);
  > div:first-child { display: grid; gap: 18px; justify-items: ${(p) => (p.$direita ? 'end' : 'start')}; order: ${(p) => (p.$direita ? 1 : 0)}; }
  @media (max-width: 760px) { grid-template-columns: minmax(0, 1fr); gap: 0; > div:first-child { order: 0; } }
`;
const acena = keyframes`30% { transform: rotate(-14deg) scale(1.12); } 65% { transform: rotate(9deg); }`;
const Pergunta = styled.blockquote`
  display: flex; flex-direction: ${(p) => (p.$direita ? 'row-reverse' : 'row')}; align-items: flex-start; gap: 18px; margin: 0; max-width: 15ch;
  font: 500 clamp(33px, 5.4vw, 76px) / 1.04 var(--f-titulo); letter-spacing: -0.03em; color: var(--titulo);
  text-align: ${(p) => (p.$direita ? 'right' : 'left')}; text-wrap: balance;
  > [role='img'] { ${aoMexer(css`${acena} 0.9s ${EASE_CSS.inOut}`)} width: 44px; height: 44px; margin-top: 5px; font-size: 18px; letter-spacing: 0; }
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
const Vez = styled.div`position: relative; display: grid; width: 100%; justify-items: ${(p) => (p.$direita ? 'end' : 'start')};`;
/** Fora da rolagem, fica escondido: não há ninguém digitando em uma página parada. */
const Digitando = styled.span`
  position: absolute; top: 26px; display: flex; gap: 7px; ${(p) => (p.$direita ? 'right: 62px;' : 'left: 62px;')}
  i { width: 11px; height: 11px; border-radius: 50%; background: ${(p) => (p.$direita ? 'var(--p-azul-forte)' : 'var(--p-rosa-forte)')}; opacity: 0; }
  @media (max-width: 600px) { ${(p) => (p.$direita ? 'right: 0;' : 'left: 0;')} }
`;
const Cena = styled.div`
  width: min(250px, 100%); justify-self: ${(p) => (p.$direita ? 'start' : 'end')}; ${camada(14)}
  @media (max-width: 760px) { width: ${(p) => p.$celular}; margin-top: 14px; justify-self: ${(p) => (p.$direita ? 'start' : 'end')}; }
`;

const FALAS = [
  { quem: ANA, pergunta: 'Quem foi ao mercado?', dono: BETO, resposta: 'Mercado', detalhe: 'Beto, 7 de março', valor: MERCADO, cena: <ListaDeMercado />, celular: '112px' },
  { quem: BETO, pergunta: 'Dá para um cinema na sexta?', resposta: 'Dá, sim', detalhe: 'O que resta em Lazer este mês', valor: RESTA_EM_LAZER, cena: <DuasEntradas />, celular: '150px' },
  { quem: ANA, pergunta: 'E aquele Pix que eu te mandei?', resposta: 'Ficou entre vocês', detalhe: 'Com os bancos dos dois conectados, não conta como gasto nem receita', valor: PIX, cena: <PixEntreVoces />, celular: '158px' },
];

export default function Conversa() {
  return (
    <Secao aria-labelledby="conversa">
      <Largura>
        <Titulo id="conversa">As perguntas de sempre, com a resposta na mesa</Titulo>
        {FALAS.map(({ quem, pergunta, dono, resposta, detalhe, valor, cena, celular }) => {
          const direita = quem === BETO;
          return (
            <Fala key={pergunta} $direita={direita} data-cena="cover" data-mexe data-fundo>
              <div>
                <Pergunta $direita={direita} data-entra={direita ? 'direita' : 'esquerda'} data-de="0.06" data-ate="0.26">
                  <Avatar pessoa={quem} /><span>{pergunta}</span>
                </Pergunta>
                <Vez $direita={direita}>
                  <Digitando $direita={direita} aria-hidden="true">
                    {[0, 1, 2].map((i) => <i key={i} data-entra="digita" data-de={0.22 + i * 0.015} data-ate={0.34 + i * 0.015} />)}
                  </Digitando>
                  <Resposta $direita={direita} data-entra="responde" data-de="0.35" data-ate="0.46">
                    {dono && <Avatar pessoa={dono} decorativo />}
                    <p><b>{resposta}</b>{detalhe}</p>
                    <Conta valor={valor} de="0.37" ate="0.48" />
                  </Resposta>
                </Vez>
              </div>
              <Cena $direita={direita} $celular={celular}>{cena}</Cena>
            </Fala>
          );
        })}
      </Largura>
    </Secao>
  );
}
