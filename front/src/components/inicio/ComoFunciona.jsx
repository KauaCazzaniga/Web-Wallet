// Componente: ComoFunciona
// Responsabilidade: do convite aos gastos chegando, em uma frase só, com três notas embaixo.
// Depende de: components/inicio (base, exemplo), components/base (Avatar, Texto)

import React from 'react';
import styled from 'styled-components';
import Avatar from '../base/Avatar';
import { SoLeitor } from '../base/Texto';
import { aoRolar, Largura } from './base';
import { ANA, BETO } from './exemplo';

const Secao = styled.section`padding-block: var(--secao);`;
const Prosa = styled.p`
  font: 400 clamp(27px, 3.9vw, 54px) / 1.24 var(--f-titulo); letter-spacing: -0.022em; color: var(--titulo);
  /* O avatar acompanha a letra: 0,86 da altura do texto em volta. */
  > [aria-hidden] { width: 1.87em; height: 1.87em; font-size: 0.46em; letter-spacing: 0; vertical-align: -0.26em; }
  sup { margin-left: 4px; font: 700 16px / 1 var(--f-texto); letter-spacing: 0; vertical-align: super; color: var(--p-azul-texto); }
  ${aoRolar}
`;
const Notas = styled.ol`
  display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--e5) clamp(24px, 4vw, 56px); margin-top: clamp(36px, 5vw, 72px); counter-reset: nota;
  li { position: relative; padding-left: 26px; font-size: 17px; counter-increment: nota; }
  li::before { content: counter(nota); position: absolute; left: 0; font-weight: 700; color: var(--p-azul-texto); }
  ${aoRolar}
  @media (max-width: 900px) { grid-template-columns: 1fr; }
`;

export default function ComoFunciona() {
  return (
    <Secao aria-labelledby="como-funciona">
      <Largura>
        <SoLeitor as="h2" id="como-funciona">Como funciona</SoLeitor>
        <Prosa>
          Puxem duas cadeiras. <Avatar pessoa={ANA} decorativo /> Um convida,<sup>1</sup> <Avatar pessoa={BETO} decorativo /> o outro aceita.
          {' '}Cada um traz as próprias contas,<sup>2</sup> e os gastos de vocês passam a chegar sozinhos,<sup>3</sup> com o nome de quem pagou.
        </Prosa>
        <Notas>
          <li>O convite é um link. Ele só funciona com o e-mail de quem foi convidado e vence em 24 horas.</li>
          <li>Você autoriza os seus bancos no Meu Pluggy. Se preferir, importe o extrato em PDF.</li>
          <li>Se uma categoria vier errada, corrija uma vez e peça para usar sempre. O Waltrix aprende.</li>
        </Notas>
      </Largura>
    </Secao>
  );
}
