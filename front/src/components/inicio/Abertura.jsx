// Componente: Abertura
// Responsabilidade: a primeira cena. A mesa se monta em menos de dois segundos e, presa enquanto a página rola, a
//   câmera chega perto: as xícaras saem, os pires viram os dois círculos e as contas do mês se juntam neles.
//   Sem movimento, é a mesa posta e, abaixo dela, os círculos já prontos.
// Depende de: components/inicio (base, objetos, Discos, Soma, exemplo, useCinema, useCenaPresa), react-router-dom

import React, { useRef } from 'react';
import { Link } from 'react-router-dom';
import styled, { css, keyframes } from 'styled-components';
import { EASE_CSS } from '../../motion/tokens';
import { fmtCurrency } from '../dashboard/dashboardUtils';
import { Acoes, camada, Cheio, Largura, Quieto } from './base';
import Discos from './Discos';
import { CONTAS } from './exemplo';
import { Chaves, ContaDeLuz, PaoNoPrato, Tampo, Vaso, XicaraDeCafe } from './objetos';
import Soma from './Soma';
import { useCenaPresa } from './useCenaPresa';
import { useMovimento } from './useCinema';

/* A mesa tem 980 unidades de lado. Tudo é medido a partir do encontro dos pires, que fica em (456, 562). */
const un = (n) => `calc(var(--mesa) * ${n / 980})`;

const Trilha = styled.section`
  --mesa: clamp(560px, min(64vw, 110svh), 1040px); --disco: ${(p) => (p.$prende ? 'min(52svh, 36vw, 520px)' : 'min(36vw, 460px)')};
  /* Onde o encontro dos pires começa, a partir do centro da tela, e onde ele termina. */
  --cx: 24vw; --cy: 10svh; --fy: 3svh;
  position: relative; overflow: clip;
  ${(p) => p.$prende && css`height: 240vh; height: 240svh; margin-top: -72px;`}
  @media (max-width: 900px) { --mesa: 118vw; --disco: ${(p) => (p.$prende ? 'min(66vw, 38svh)' : 'min(66vw, 400px)')}; --cx: 2vw; --cy: calc(max(600px, 100svh - 250px) - 50svh); --fy: -2svh; }
  @media (max-width: 760px) { ${(p) => p.$prende && css`height: 220vh; height: 220svh; margin-top: -64px;`} }
  @media (max-width: 600px) { --mesa: 142vw; --cx: -6vw; --cy: calc(max(620px, 100svh - 150px) - 50svh); --fy: -6svh; }
`;
const Tela = styled.div`
  position: relative; overflow: clip; min-height: min(100vh, 820px); min-height: min(100svh, 820px);
  ${(p) => p.$prende && css`position: sticky; top: 0; height: 100vh; height: 100svh; min-height: 540px; padding-top: 72px;`}
  @media (max-width: 900px) { ${(p) => !p.$prende && css`min-height: 940px; --cy: 250px;`} }
  @media (max-width: 600px) { ${(p) => !p.$prende && css`min-height: 800px; --cy: 260px;`} }
`;
const chegarDeBaixo = keyframes`from { transform: translateY(28px); }`;
const Texto = styled.div`
  /* A caixa do título passa por cima da mesa: só o texto e os botões recebem o mouse. */
  position: relative; z-index: 3; width: fit-content; max-width: 100%; pointer-events: none; p, a { pointer-events: auto; } padding-top: clamp(28px, 4vw, 56px);
  h1 {
    font-size: clamp(48px, min(8.8vw, 15svh), 136px); line-height: 0.96; letter-spacing: -0.045em; text-wrap: wrap;
    @media (max-width: 600px) { font-size: 15vw; }
  }
  p { width: min(390px, 100%); margin: clamp(22px, 4svh, 44px) 0 var(--e5); font-size: clamp(18px, 1.6vw, 21px); }
  @media (max-width: 900px) { p { width: min(520px, 100%); } }
  /* Só desloca: o texto se lê desde o primeiro quadro. */
  @media (prefers-reduced-motion: no-preference) { h1 { animation: ${chegarDeBaixo} 0.7s ${EASE_CSS.out}; } }
`;

const Camera = styled.div`position: absolute; z-index: 1; left: 50%; top: 50%; transform: translate(var(--cx), var(--cy));`;

const mesaChega = keyframes`from { transform: scale(0.55) rotate(-14deg); opacity: 0; }`;
const daEsquerda = keyframes`from { transform: translateX(-85vw); }`;
const daDireita = keyframes`from { transform: translateX(85vw); }`;
const pousa = keyframes`from { transform: scale(1.7) rotate(-50deg); opacity: 0; } 70% { transform: scale(0.96) rotate(4deg); opacity: 1; }`;
const desliza = keyframes`from { transform: translate(-60vw, -30vh) rotate(-260deg); opacity: 0; } 40% { opacity: 1; } 80% { transform: rotate(10deg); }`;
const cai = keyframes`from { transform: translateY(-90vh) rotate(38deg) scale(1.3); } 72% { transform: rotate(-4deg); } 86% { transform: rotate(2deg); }`;
const carimba = keyframes`from { transform: scale(2.4) rotate(-12deg); opacity: 0; } 65% { transform: scale(0.92); opacity: 1; }`;

/** Lugar de uma peça: centro em (x, y) da mesa e largura, em unidades. A rolagem move este elemento. */
const Lugar = styled.div`
  position: absolute; left: ${(p) => un(p.$x - 456)}; top: ${(p) => un(p.$y - 562)}; width: ${(p) => un(p.$l)};
  transform: translate(-50%, -50%) rotate(${(p) => p.$giro || 0}deg);
  /* Em uma coluna só, longe dos botões. */
  @media (max-width: 900px) { ${(p) => p.$perto && css`left: ${un(p.$perto[0] - 456)}; top: ${un(p.$perto[1] - 562)};`} }
`;
const Entrada = styled.div`
  ${(p) => (p.$funda ? camada(p.$funda) : '')}
  > div { transform-origin: center; ${(p) => p.$sombra && css`filter: drop-shadow(0 10px 10px color-mix(in srgb, var(--sombra-da-mesa) 20%, transparent));`} }
  @media (prefers-reduced-motion: no-preference) {
    > div { animation: ${(p) => p.$chega} both; }
    .selo { transform-box: fill-box; transform-origin: center; animation: ${carimba} 0.4s 1.55s ${EASE_CSS.out} both; }
  }
`;
const Peca = ({ nome, x, y, perto, l, giro, chega, funda, sombra = true, mexe = true, children }) => (
  <Lugar $x={x} $y={y} $perto={perto} $l={l} $giro={giro} data-peca={nome}>
    <Entrada $chega={chega} $funda={funda} $sombra={sombra}><div data-mexe={mexe ? '' : undefined}>{children}</div></Entrada>
  </Lugar>
);
/** A luz da janela, de manhã, atravessando a mesa. */
const Luz = styled.i`
  position: absolute; left: ${un(-300)}; top: ${un(-470)}; width: ${un(620)}; height: ${un(900)}; pointer-events: none;
  background:
    linear-gradient(var(--superficie), var(--superficie)) 0 0 / 46% 47%, linear-gradient(var(--superficie), var(--superficie)) 100% 0 / 46% 47%,
    linear-gradient(var(--superficie), var(--superficie)) 0 100% / 46% 47%, linear-gradient(var(--superficie), var(--superficie)) 100% 100% / 46% 47%;
  background-repeat: no-repeat; opacity: 0.42; transform: skewX(-24deg) rotate(12deg);
`;
/* Na mesa, os discos têm o tamanho dos pires (316 unidades). Na cena, chegam ao tamanho final sem perder nitidez. */
const Pires = styled.div`
  position: absolute; --ax: -32.9%; --ay: -13.3%; --traco: 0;
  ${(p) => !p.$prende && css`--disco: ${un(316)};`}
  ${camada(5)}
  .a, .b { box-shadow: 0 12px 26px color-mix(in srgb, var(--sombra-da-mesa) 16%, transparent); }
`;
/* A chegada anima o próprio disco pela propriedade 'translate', livre do 'transform' que a rolagem conduz. */
const vemA = keyframes`from { translate: -100vw 0; }`;
const vemB = keyframes`from { translate: 100vw 0; }`;
const voltaA = keyframes`from { translate: 200vw 0; }`;
const voltaB = keyframes`from { translate: -200vw 0; }`;
const chegada = (quadros) => css`animation: ${quadros} 0.95s 0.12s ${EASE_CSS.out} both;`;
const DiscosDaMesa = styled(Discos)`
  @media (prefers-reduced-motion: no-preference) {
    > .a, > .lente { ${chegada(vemA)} } > .b, > .anel { ${chegada(vemB)} }
    > .lente > i { ${chegada(voltaA)} } > .anel > i { ${chegada(voltaB)} }
  }
`;

const Conto = styled.div`
  position: absolute; z-index: 3; left: 50%; top: calc(50svh + var(--fy)); display: grid; padding: 10px 18px 12px; border-radius: 4px;
  background: var(--superficie); color: var(--titulo); font-size: 16px; line-height: 1.3; white-space: nowrap; opacity: 0; pointer-events: none;
  box-shadow: 0 14px 26px -12px color-mix(in srgb, var(--sombra-da-mesa) 45%, transparent);
  border-left: 5px solid ${(p) => ({ ana: 'var(--p-azul-forte)', beto: 'var(--p-rosa-forte)', casa: 'var(--titulo)' })[p.$de]};
  b { font: 500 20px var(--f-titulo); }
  @media (max-width: 600px) { padding: 7px 12px 8px; font-size: 14px; b { font-size: 16px; } }
`;

export default function Abertura() {
  const { prende } = useMovimento();
  const trilha = useRef(null);
  useCenaPresa(trilha, prende);
  const fimDaConta = prende ? { de: 0.44, ate: 0.72 } : { de: 0.1, ate: 0.45 };

  return (
    <Trilha ref={trilha} $prende={prende} aria-labelledby="abertura" data-cena={prende ? 'contain' : 'cover'}>
      <Tela $prende={prende} data-fundo>
        <Largura>
          <Texto data-texto>
            <h1 id="abertura">Amor, a gente<br /> já pagou<br /> a luz?</h1>
            <p>Com as contas de vocês na mesma mesa, ninguém precisa lembrar de tudo. Os dois abrem o Waltrix e veem.</p>
            <Acoes>
              <Cheio as={Link} to="/login" $variante="principal">Entrar</Cheio>
              <Quieto as="a" href="#convite" $variante="texto">Recebi um convite</Quieto>
            </Acoes>
          </Texto>
        </Largura>
        <Camera data-camera aria-hidden="true">
          <Peca nome="tampo" x={490} y={490} l={980} chega={css`${mesaChega} 0.8s ${EASE_CSS.out}`} funda={-8} sombra={false} mexe={false}><div data-tampo><Tampo /></div></Peca>
          <Luz data-luz />
          <Pires $prende={prende} data-pires><DiscosDaMesa /></Pires>
          <Peca nome="pao" x={236} y={808} l={210} giro={-8} funda={9} chega={css`${daEsquerda} 0.9s 0.35s ${EASE_CSS.out}`}><PaoNoPrato /></Peca>
          <Peca nome="vaso" x={838} y={760} l={250} funda={22} chega={css`${daDireita} 0.9s 0.45s ${EASE_CSS.out}`}><Vaso /></Peca>
          <Peca nome="azul" x={318} y={506} l={260} funda={15} chega={css`${pousa} 0.6s 0.7s ${EASE_CSS.out}`}><XicaraDeCafe /></Peca>
          <Peca nome="rosa" x={594} y={618} l={260} funda={15} chega={css`${pousa} 0.6s 0.82s ${EASE_CSS.out}`}><XicaraDeCafe leite /></Peca>
          <Peca nome="chaves" x={362} y={250} perto={[318, 300]} l={204} giro={-24} funda={12} chega={css`${desliza} 0.8s 0.75s ${EASE_CSS.out}`}><Chaves /></Peca>
          <Peca nome="conta" x={712} y={322} perto={[752, 396]} l={226} giro={9} funda={26} chega={css`${cai} 0.75s 0.95s ${EASE_CSS.out}`}><ContaDeLuz /></Peca>
        </Camera>
        {prende && CONTAS.map((c) => <Conto key={c.nome} $de={c.de} data-conto={c.de} aria-hidden="true">{c.nome}<b>{fmtCurrency(c.valor)}</b></Conto>)}
        {prende && <Soma prende conta={fimDaConta} />}
      </Tela>
      {!prende && <Soma conta={fimDaConta} />}
    </Trilha>
  );
}
