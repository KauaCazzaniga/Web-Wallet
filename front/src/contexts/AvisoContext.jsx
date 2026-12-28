/* eslint-disable react-refresh/only-export-components */
// Contexto: AvisoContext
// Responsabilidade: a mensagem curta depois de uma ação, com até duas ações (Desfazer, Usar sempre).
//   Um aviso por vez; o tempo para enquanto a pessoa está com o mouse ou o foco nele.
// Depende de: motion/tokens, styled-components

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import styled, { keyframes } from 'styled-components';
import { X } from 'lucide-react';
import { DUR_CSS, EASE_CSS } from '../motion/tokens';

const DURACAO_MS = 5000;
/** Com ação dentro, a pessoa precisa ler, decidir e alcançar o botão. */
const DURACAO_COM_ACAO_MS = 12000;

const subir = keyframes`from { opacity: 0; transform: translateY(8px); }`;

const Regiao = styled.div`
  position: fixed; inset: auto 0 0 0; z-index: 800; display: grid; justify-items: center; pointer-events: none;
  /* A folga é a da barra da cor em teste (casa/BarraDaPrevia). */
  padding: 0 var(--e4) calc(var(--e5) + var(--folga-da-previa, 0px));
  @media (max-width: 760px) { padding-bottom: calc(84px + var(--folga-da-previa, 0px) + env(safe-area-inset-bottom, 0px)); }
`;
const Caixa = styled.div`
  pointer-events: auto; display: flex; align-items: center; gap: 4px 12px; flex-wrap: wrap;
  max-width: min(680px, 100%); padding: 6px 6px 6px 18px; border-radius: var(--raio-menor);
  position: relative; overflow: hidden; background: var(--titulo); color: var(--fundo); box-shadow: var(--sombra);
  &::before {
    content: ''; position: absolute; inset: 0 auto 0 0; width: 6px;
    background: ${(p) => (p.$erro ? 'var(--brilho-erro)' : 'linear-gradient(var(--brilho-inicio) 50%, var(--brilho-fim) 50%)')};
  }
  font: 400 var(--t-corpo) / 1.4 var(--f-texto);
  animation: ${subir} ${DUR_CSS.base} ${EASE_CSS.out};
  @media (prefers-reduced-motion: reduce) { animation: none; }
  > span { flex: 1 1 auto; padding-block: 6px; overflow-wrap: anywhere; }
  button {
    min-height: 44px; min-width: 44px; padding: 6px 10px; border: 0; border-radius: var(--raio-menor);
    background: none; color: inherit; font: 700 var(--t-corpo) / 1.25 var(--f-texto); cursor: pointer;
    text-decoration: underline; text-underline-offset: 4px; text-decoration-thickness: 2px;
    transition: background ${DUR_CSS.fast}, transform ${DUR_CSS.fast};
    &:active { transform: scale(0.96); }
    @media (hover: hover) { &:hover { background: color-mix(in srgb, var(--fundo) 16%, transparent); } }
  }
  > :last-child { margin-left: auto; }
  button svg { display: block; margin: auto; }
  :focus-visible { outline-color: var(--fundo); outline-offset: -3px; }
`;

const AvisoContext = createContext(null);

export function AvisoProvider({ children }) {
  const [aviso, setAviso] = useState(null);
  const [parado, setParado] = useState(false);
  const numeroRef = useRef(0);

  /**
   * @param {string} mensagem
   * @param {{ tipo?: 'ok'|'erro', acoes?: Array<{ nome: string, aoClicar: () => void }> }} [opcoes]
   */
  const avisar = useCallback((mensagem, { tipo = 'ok', acoes = [] } = {}) => {
    numeroRef.current += 1;
    setParado(false);
    setAviso({ numero: numeroRef.current, mensagem, tipo, acoes });
  }, []);
  /** Assinatura dos hooks e componentes antigos: `notify(mensagem, 'error')`. */
  const notify = useCallback((mensagem, tipo) => avisar(mensagem, { tipo: tipo === 'error' ? 'erro' : 'ok' }), [avisar]);
  const fechar = useCallback(() => setAviso(null), []);

  useEffect(() => {
    if (!aviso || parado) return undefined;
    const tempo = setTimeout(fechar, aviso.acoes.length ? DURACAO_COM_ACAO_MS : DURACAO_MS);
    return () => clearTimeout(tempo);
  }, [aviso, parado, fechar]);

  const valor = useMemo(() => ({ avisar, notify }), [avisar, notify]);

  return (
    <AvisoContext.Provider value={valor}>
      {children}
      {/* As duas regiões ficam sempre no DOM: criada junto com o texto, a mensagem não é anunciada. */}
      <Regiao>
        {['ok', 'erro'].map((tipo) => (
          <div key={tipo} role={tipo === 'erro' ? 'alert' : 'status'}>
            {aviso?.tipo === tipo && (
              <Caixa
                key={aviso.numero} $erro={tipo === 'erro'}
                onMouseEnter={() => setParado(true)} onMouseLeave={() => setParado(false)}
                onFocus={() => setParado(true)} onBlur={() => setParado(false)}
              >
                <span>{aviso.mensagem}</span>
                {aviso.acoes.map(({ nome, aoClicar }) => (
                  <button key={nome} type="button" onClick={() => { fechar(); aoClicar(); }}>{nome}</button>
                ))}
                <button type="button" aria-label="Fechar aviso" onClick={fechar}><X size={18} aria-hidden="true" /></button>
              </Caixa>
            )}
          </div>
        ))}
      </Regiao>
    </AvisoContext.Provider>
  );
}

export const useAviso = () => {
  const contexto = useContext(AvisoContext);
  if (!contexto) throw new Error('useAviso precisa ser usado dentro de AvisoProvider.');
  return contexto;
};
