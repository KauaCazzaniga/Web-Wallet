/* eslint-disable react-refresh/only-export-components */
// Componente: Dialogo
// Responsabilidade: janela acessível: prende o foco, fecha com Esc e no fundo, devolve o foco a quem
//   abriu e trava a rolagem da página. No celular sobe da borda de baixo.
// Depende de: motion/tokens, components/base/Botao

import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import styled, { keyframes } from 'styled-components';
import { X } from 'lucide-react';
import { DUR_CSS, EASE_CSS } from '../../motion/tokens';
import { BotaoIcone } from './Botao';
import { TituloSecao } from './Texto';

const surgir = keyframes`from { opacity: 0; transform: translateY(18px) scale(0.97); }`;
const subir = keyframes`from { transform: translateY(40%); }`;
const clarear = keyframes`from { opacity: 0; }`;

const Fundo = styled.div`
  position: fixed; inset: 0; z-index: 700; display: grid; place-items: center; padding: var(--e4);
  background: var(--veu); animation: ${clarear} ${DUR_CSS.fast} ${EASE_CSS.out};
  @media (max-width: 760px) { padding: var(--e5) 0 0; place-items: end stretch; }
  @media (prefers-reduced-motion: reduce) { animation: none; }
`;
const Janela = styled.div`
  display: flex; flex-direction: column; width: min(${(p) => p.$largura}px, 100%); max-height: min(88dvh, 860px);
  border-radius: var(--raio-maior); background: var(--superficie); color: var(--texto); box-shadow: var(--sombra);
  font: 400 var(--t-corpo) / 1.5 var(--f-texto); font-variant-numeric: tabular-nums;
  animation: ${surgir} ${DUR_CSS.base} ${EASE_CSS.out};
  &:focus { outline: none; }
  @media (max-width: 760px) {
    width: 100%; max-height: 92dvh; border-radius: var(--raio-maior) var(--raio-maior) 0 0; animation-name: ${subir};
  }
  @media (prefers-reduced-motion: reduce) { animation: none; }
`;
const Topo = styled.div`
  display: flex; align-items: flex-start; justify-content: space-between; gap: var(--e3);
  padding: var(--e5) var(--e5) var(--e3);
  > button { flex: none; margin: -8px -8px 0 0; }
  @media (hover: hover) and (prefers-reduced-motion: no-preference) { > button:hover svg { transform: rotate(90deg); } }
  h2 { overflow-wrap: anywhere; }
`;
const Corpo = styled.div`
  overflow-y: auto; overscroll-behavior: contain; padding: 4px var(--e5) var(--e5);
  &:last-child { padding-bottom: calc(var(--e5) + env(safe-area-inset-bottom, 0px)); }
`;
/** Botões da janela. A ação principal vem por último na leitura e à direita. */
export const Acoes = styled.div`
  display: flex; justify-content: flex-end; flex-wrap: wrap; gap: var(--e3); margin-top: var(--e5);
  @media (max-width: 760px) { > * { flex: 1; } }
`;

const FOCAVEIS = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';
/** Janelas abertas, da primeira para a última: só a de cima responde ao Esc. */
const abertas = [];

/**
 * @param {string} titulo
 * @param {() => void} aoFechar
 * @param {boolean} [bloqueado] - enquanto salva: nem Esc nem clique fora fecham
 * @param {number} [largura]
 */
export default function Dialogo({ titulo, aoFechar, bloqueado = false, largura = 560, children }) {
  const id = useId();
  const janelaRef = useRef(null);
  const fecharRef = useRef(null);
  // Lido no primeiro render, antes de um autoFocus: é quem abriu a janela.
  const [origem] = useState(() => document.activeElement);
  useEffect(() => { fecharRef.current = bloqueado ? null : aoFechar; }, [bloqueado, aoFechar]);

  useEffect(() => {
    const janela = janelaRef.current;
    abertas.push(janela);
    // Um campo com autoFocus já ficou com o foco; sem ele, a própria janela é anunciada pelo título.
    if (!janela.contains(document.activeElement)) janela.focus();
    const aoTeclar = (e) => {
      if (e.key !== 'Escape' || abertas[abertas.length - 1] !== janela) return;
      e.stopPropagation();
      fecharRef.current?.();
    };
    document.addEventListener('keydown', aoTeclar);
    const rolagem = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      abertas.splice(abertas.indexOf(janela), 1);
      document.removeEventListener('keydown', aoTeclar);
      document.body.style.overflow = rolagem;
      origem?.focus?.();
    };
  }, [origem]);

  const prenderFoco = (e) => {
    if (e.key !== 'Tab') return;
    const lista = [...janelaRef.current.querySelectorAll(FOCAVEIS)];
    if (!lista.length) { e.preventDefault(); return; }
    const [primeiro, ultimo] = [lista[0], lista[lista.length - 1]];
    const atual = document.activeElement;
    if (e.shiftKey ? (atual === primeiro || atual === janelaRef.current) : atual === ultimo) {
      e.preventDefault();
      (e.shiftKey ? ultimo : primeiro).focus();
    }
  };

  return createPortal(
    // mousedown, e não click: soltar fora depois de selecionar um texto dentro não pode fechar.
    <Fundo onMouseDown={(e) => e.target === e.currentTarget && fecharRef.current?.()}>
      <Janela
        ref={janelaRef} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1}
        onKeyDown={prenderFoco} $largura={largura}
      >
        <Topo>
          <TituloSecao id={id}>{titulo}</TituloSecao>
          <BotaoIcone aria-label="Fechar" onClick={aoFechar} disabled={bloqueado}><X size={20} aria-hidden="true" /></BotaoIcone>
        </Topo>
        <Corpo>{children}</Corpo>
      </Janela>
    </Fundo>,
    document.body,
  );
}
