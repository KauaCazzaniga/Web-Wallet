// Componente: Segmento
// Responsabilidade: escolher uma entre poucas opções, todas à vista (pessoa, formato, cor).
// Depende de: tokens (variáveis CSS)

import React from 'react';
import styled from 'styled-components';

const Grupo = styled.div`
  display: inline-flex; flex-wrap: wrap; gap: var(--e1); padding: var(--e1); max-width: 100%;
  border-radius: calc(var(--raio) + 4px); background: var(--superficie); box-shadow: inset 0 0 0 1px var(--linha);
`;
const Opcao = styled.button`
  display: inline-flex; align-items: center; gap: var(--e2); min-height: 44px; padding: 6px 14px;
  border: 0; border-radius: var(--raio); background: none; color: var(--texto);
  font: 600 var(--t-corpo) / 1.25 var(--f-texto); cursor: pointer;
  &:hover { color: var(--acao); }
  &[aria-pressed='true'] { background: var(--acao-suave); color: var(--acao); }
  @media (max-width: 760px) { padding-inline: 11px; }
  @media (forced-colors: active) { &[aria-pressed='true'] { outline: 2px solid Highlight; } }
`;

/**
 * @param {string} rotulo - para leitor de tela: o que está sendo escolhido
 * @param {Array<{ valor: string, nome: string, icone?: React.ReactNode }>} opcoes
 * @param {string} valor
 * @param {(valor: string) => void} aoMudar
 */
export default function Segmento({ rotulo, opcoes, valor, aoMudar, disabled = false }) {
  return (
    <Grupo role="group" aria-label={rotulo}>
      {opcoes.map((o) => (
        <Opcao
          key={o.valor} type="button" aria-pressed={valor === o.valor} disabled={disabled}
          onClick={() => valor !== o.valor && aoMudar(o.valor)}
        >
          {o.icone}{o.nome}
        </Opcao>
      ))}
    </Grupo>
  );
}
