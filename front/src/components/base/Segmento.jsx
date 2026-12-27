// Componente: Segmento
// Responsabilidade: escolher uma entre poucas opções, todas à vista (pessoa, formato, cor).
// Depende de: tokens (variáveis CSS), motion/efeitos, motion/useDeslizar

import React from 'react';
import styled from 'styled-components';
import { comMouse, onda } from '../../motion/efeitos';
import { DUR_CSS } from '../../motion/tokens';
import { useDeslizar } from '../../motion/useDeslizar';

const Grupo = styled.div`
  position: relative; isolation: isolate; display: inline-flex; flex-wrap: wrap; gap: var(--e1); padding: var(--e1); max-width: 100%;
  border-radius: calc(var(--raio) + 4px); background: var(--superficie); box-shadow: inset 0 0 0 1px var(--linha);
`;
const Opcao = styled.button`
  display: inline-flex; align-items: center; gap: var(--e2); min-height: 44px; padding: 6px 14px;
  border: 0; border-radius: var(--raio); background: none; color: var(--texto);
  font: 600 var(--t-corpo) / 1.25 var(--f-texto); cursor: pointer; transition: color ${DUR_CSS.fast};
  -webkit-tap-highlight-color: transparent;
  ${onda('var(--acao)')}
  ${comMouse`&:hover:not(:disabled) { color: var(--acao); } &:hover:not(:disabled):not([aria-pressed='true']) { background: var(--trilho); }`}
  /* A marca desliza para fora da opção: aqui nada pode cortá-la. */
  &[aria-pressed='true'] { color: var(--acao); overflow: visible; }
  &[aria-pressed='true']::after { display: none; }
  @media (max-width: 760px) { padding-inline: 11px; }
  @media (forced-colors: active) { &[aria-pressed='true'] { outline: 2px solid Highlight; } }
`;

const Marca = styled.i`
  position: absolute; inset: 0; z-index: -1; border-radius: inherit; transform-origin: left; pointer-events: none;
  background: var(--acao-suave); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--acao) 22%, transparent);
`;

/**
 * @param {string} rotulo - para leitor de tela: o que está sendo escolhido
 * @param {Array<{ valor: string, nome: string, icone?: React.ReactNode }>} opcoes
 * @param {string} valor
 * @param {(valor: string) => void} aoMudar
 */
export default function Segmento({ rotulo, opcoes, valor, aoMudar, disabled = false }) {
  const marca = useDeslizar(valor);
  return (
    <Grupo role="group" aria-label={rotulo}>
      {opcoes.map((o) => (
        <Opcao
          key={o.valor} type="button" aria-pressed={valor === o.valor} disabled={disabled}
          onClick={() => valor !== o.valor && aoMudar(o.valor)}
        >
          {valor === o.valor && <Marca ref={marca} aria-hidden="true" />}{o.icone}{o.nome}
        </Opcao>
      ))}
    </Grupo>
  );
}
