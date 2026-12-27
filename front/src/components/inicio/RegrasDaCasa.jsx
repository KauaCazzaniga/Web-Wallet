// Componente: RegrasDaCasa
// Responsabilidade: o que os dois veem e o que só o dono controla. Cada frase é uma regra real do servidor
//   (EC-1 a EC-13, back/src/controllers/CLAUDE.md): mudou a regra, muda o texto.
// Depende de: components/inicio/base

import React from 'react';
import styled from 'styled-components';
import { aoRolar, Largura } from './base';

const Secao = styled.section`padding-block: var(--secao);`;
const Colunas = styled(Largura)`
  display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.5fr); gap: clamp(36px, 7vw, 110px);
  @media (max-width: 900px) { grid-template-columns: minmax(0, 1fr); }
`;
const Titulo = styled.h2`font-size: clamp(36px, 5vw, 68px); letter-spacing: -0.03em; ${aoRolar}`;
const Regra = styled.li`
  display: grid; grid-template-columns: 64px minmax(0, 1fr); padding: 26px 0; border-top: 1px solid var(--linha);
  > span { font: 400 42px / 1 var(--f-titulo); color: var(--contorno); }
  h3 { margin-bottom: 6px; font-size: clamp(22px, 2vw, 27px); letter-spacing: -0.01em; }
  ${aoRolar}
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
        <Titulo id="regras">Regras da casa</Titulo>
        <ol>
          {REGRAS.map(([titulo, texto], i) => (
            <Regra key={titulo}><span aria-hidden="true">{i + 1}</span><div><h3>{titulo}</h3><p>{texto}</p></div></Regra>
          ))}
        </ol>
      </Colunas>
    </Secao>
  );
}
