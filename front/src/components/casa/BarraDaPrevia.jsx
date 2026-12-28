// Componente: BarraDaPrevia
// Responsabilidade: enquanto há uma cor da casa em teste (EC-14), guardar ou cancelar de qualquer tela. Fica presa
//   embaixo, acima da navegação do celular e atrás das janelas, e abre espaço para não cobrir o fim da página.
// Depende de: EspacoContext, AvisoContext, components/base

import React, { useState } from 'react';
import styled, { createGlobalStyle, css, keyframes } from 'styled-components';
import Botao from '../base/Botao';
import { SoLeitor } from '../base/Texto';
import { useAviso } from '../../contexts/AvisoContext';
import { useCorDaCasa, useEspaco } from '../../contexts/EspacoContext';
import { DUR_CSS, EASE_CSS } from '../../motion/tokens';

const chegar = keyframes`from { opacity: 0; transform: translateY(12px); }`;
/** `--folga-da-previa`: a página e os avisos sobem esse tanto (Casca e AvisoContext). O foco também não fica atrás. */
const Folga = createGlobalStyle`
  :root { --folga-da-previa: 72px; scroll-padding-bottom: 104px; }
  @media (max-width: 760px) { :root { --folga-da-previa: 104px; scroll-padding-bottom: 184px; } }
`;
const Faixa = styled.section`
  /* Abaixo da navegação e das janelas: o menu Mais e qualquer janela abrem por cima. */
  position: fixed; inset: auto 0 var(--e5); z-index: 290; display: flex; justify-content: center; padding: 0 var(--e4); pointer-events: none;
  @media (max-width: 760px) { bottom: calc(74px + env(safe-area-inset-bottom, 0px)); padding: 0 8px; }
`;
const Caixa = styled.div`
  pointer-events: auto; display: flex; align-items: center; justify-content: space-between; gap: 6px var(--e5); width: min(620px, 100%);
  padding: 10px 10px 10px 20px; border-radius: var(--raio); background: var(--superficie); color: var(--titulo);
  box-shadow: var(--sombra), inset 0 0 0 1px var(--contorno); font: 400 var(--t-corpo) / 1.35 var(--f-texto);
  ${(p) => p.$entra && css`animation: ${chegar} ${DUR_CSS.base} ${EASE_CSS.out};`}
  > div { display: flex; flex: none; gap: var(--e2); }
  @media (max-width: 760px) {
    flex-direction: column; align-items: stretch; padding: 10px;
    > span { padding-left: 6px; font-size: var(--t-mini); }
    > div > * { flex: 1 1 auto; padding-inline: 12px; }
  }
  @media (prefers-reduced-motion: reduce) { animation: none; }
`;

/**
 * @param {object} props
 * @param {() => boolean} [props.podeSalvar] - conferência do painel; `false` impede de guardar
 * @param {() => void} [props.aoEncerrar] - depois de guardar ou cancelar, com a barra fora da tela. Sem ele, o foco
 *   vai para o conteúdo, porque o botão usado some.
 */
export default function BarraDaPrevia({ podeSalvar, aoEncerrar }) {
  const { outra } = useEspaco();
  const { emTeste, corNoSite, salvandoCor, desfazerPrevia, definirCorDaCasa } = useCorDaCasa();
  const { avisar } = useAviso();
  // Trocar de tela com a prévia aberta não é uma chegada: a barra já estava lá.
  const [jaEstava] = useState(emTeste);

  const encerrar = aoEncerrar || (() => document.getElementById('conteudo')?.focus({ preventScroll: true }));
  const guardar = async (cor) => {
    try {
      await definirCorDaCasa(cor);
      avisar(outra ? `Cor guardada. ${outra.curto} vê a mudança ao abrir o app.` : 'Cor guardada.');
    } catch {
      avisar('Não foi possível guardar a cor. O site voltou à de antes.', { tipo: 'erro', acoes: [{ nome: 'Tentar de novo', aoClicar: () => guardar(cor) }] });
    }
    encerrar();
  };

  const recado = outra ? 'Por enquanto só você está vendo esta cor.' : 'Esta cor ainda não foi guardada.';
  return (
    <>
      <SoLeitor role="status">{emTeste ? recado : ''}</SoLeitor>
      {emTeste && (
        <Faixa aria-label="Cor em teste">
          <Folga />
          <Caixa $entra={!jaEstava}>
            <span aria-hidden="true">{recado}</span>
            <div>
              <Botao onClick={() => { desfazerPrevia(); encerrar(); }} disabled={salvandoCor}>Cancelar</Botao>
              <Botao $variante="principal" onClick={() => { if (!podeSalvar || podeSalvar()) guardar(corNoSite); }} disabled={salvandoCor}>
                {salvandoCor ? 'Salvando…' : outra ? 'Salvar para nós dois' : 'Salvar'}
              </Botao>
            </div>
          </Caixa>
        </Faixa>
      )}
    </>
  );
}
