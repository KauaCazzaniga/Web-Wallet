// Componente: PainelDeCor
// Responsabilidade: escolher qualquer cor: arrastando no espectro, pelos canais vermelho, verde e azul ou pelo
//   código. Cada mudança sai na hora por `aoMudar`; guardar é de quem usa.
// Depende de: components/base, utils/cor, styles/paleta (degradês), motion/tokens

import React, { useState } from 'react';
import styled, { css } from 'styled-components';
import Campo from '../base/Campo';
import { Nota } from '../base/Texto';
import { hexDe, hexDeHsl, hslDe, normalizarCor, rgbDe } from '../../utils/cor';
import { ESPECTRO } from '../../styles/paleta';
import { DUR_CSS, EASE_CSS } from '../../motion/tokens';

const Grade = styled.div`
  display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: var(--e4) var(--e6); align-items: start;
  @media (max-width: 760px) { grid-template-columns: minmax(0, 1fr); }
`;
const Coluna = styled.div`display: grid; gap: var(--e3); min-width: 0;`;
const Area = styled.div`
  position: relative; height: 232px; border-radius: var(--raio-menor); background: ${ESPECTRO}; box-shadow: inset 0 0 0 1px var(--contorno);
  cursor: crosshair; touch-action: none; user-select: none; -webkit-tap-highlight-color: transparent;
  @media (max-width: 760px) { height: 188px; }
  @media (forced-colors: active) { forced-color-adjust: none; }
`;
/** O anel de duas cores aparece sobre qualquer ponto do espectro. Fica por dentro das bordas, para não cortar. */
const Mira = styled.i`
  position: absolute; width: 28px; height: 28px; margin: -14px 0 0 -14px;
  border-radius: 50%; border: 3px solid var(--superficie); box-shadow: 0 0 0 1.5px var(--titulo), inset 0 0 0 1px var(--titulo); pointer-events: none;
  transition: transform ${DUR_CSS.fast} ${EASE_CSS.mola};
  ${Area}:active & { transform: scale(1.25); }
  @media (prefers-reduced-motion: reduce) { transition: none; ${Area}:active & { transform: none; } }
`;
const trilho = css`height: 16px; border: 0; border-radius: 8px; background: var(--trilha); box-shadow: inset 0 0 0 1px var(--contorno);`;
const pino = css`
  appearance: none; width: 28px; height: 28px; border: 3px solid var(--superficie); border-radius: 50%; background: var(--titulo);
  box-shadow: 0 0 0 1.5px var(--titulo); cursor: grab;
`;
const Canal = styled.label`
  display: grid; grid-template-columns: 1fr auto; column-gap: var(--e3); font-weight: 700; color: var(--titulo);
  > span:nth-child(2) { font: 500 var(--t-corpo) var(--f-titulo); }
  input {
    grid-column: 1 / -1; appearance: none; width: 100%; height: 44px; margin: 0; background: none; cursor: pointer; border-radius: var(--raio-menor);
    &::-webkit-slider-runnable-track { ${trilho} }
    &::-webkit-slider-thumb { ${pino} margin-top: -6px; }
    &::-moz-range-track { ${trilho} }
    &::-moz-range-thumb { ${pino} box-sizing: border-box; }
  }
  @media (forced-colors: active) { input { appearance: auto; } }
`;
const Codigo = styled.div`
  display: grid; grid-template-columns: 48px minmax(0, 1fr); gap: var(--e3); align-items: end;
  > i { height: 48px; border-radius: var(--raio-menor); box-shadow: inset 0 0 0 1px var(--contorno); }
`;

const CANAIS = ['Vermelho', 'Verde', 'Azul'];
const PASSOS = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, 0.03], ArrowDown: [0, -0.03] };
/** Posição da mira, sem sair da área nas bordas. */
const dentro = (parte) => `clamp(14px, ${parte * 100}%, calc(100% - 14px))`;
const limitar = (v, min, max) => Math.min(max, Math.max(min, v));

/**
 * O espectro. Clicar põe a cor que está sob o dedo; as setas andam pelo matiz e pela claridade.
 * @param {{ cor: string, aoMudar: (cor: string) => void }} props
 */
function Espectro({ cor, aoMudar }) {
  // O ponto é lembrado porque branco, preto e cinza não têm matiz, e a mira pularia para a borda.
  const [ponto, setPonto] = useState(() => ({ h: 210, l: 0.5 }));
  const lida = hslDe(cor);
  const { h, l } = hexDeHsl({ ...ponto, s: 1 }) === cor ? ponto : { h: lida.h ?? ponto.h, l: lida.l };

  const ir = (matiz, claridade) => {
    const novo = { h: limitar(matiz, 0, 360), l: limitar(claridade, 0, 1) };
    setPonto(novo);
    aoMudar(hexDeHsl({ ...novo, s: 1 }));
  };
  const seguir = (e) => {
    const { left, top, width, height } = e.currentTarget.getBoundingClientRect();
    if (width && height) ir(((e.clientX - left) / width) * 360, 1 - (e.clientY - top) / height);
  };

  return (
    <Area
      role="slider" tabIndex={0} aria-label="Todas as cores" aria-describedby="espectro-dica"
      aria-valuemin={0} aria-valuemax={360} aria-valuenow={Math.round(h)} aria-valuetext={`${cor}, ${Math.round(l * 100)}% clara`}
      onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture?.(e.pointerId); seguir(e); }}
      onPointerMove={(e) => { if (e.buttons) seguir(e); }}
      onKeyDown={(e) => {
        const passo = PASSOS[e.key];
        if (!passo) return;
        e.preventDefault();
        ir(h + passo[0], l + passo[1]);
      }}
    >
      <Mira style={{ left: dentro(h / 360), top: dentro(1 - l), background: cor }} />
    </Area>
  );
}

/**
 * @param {object} props
 * @param {string} props.cor - #rrggbb
 * @param {(cor: string) => void} props.aoMudar
 * @param {string|null} props.codigo - o que está digitado e ainda não é uma cor; null: o campo mostra a cor
 * @param {(codigo: string|null) => void} props.aoDigitar
 * @param {boolean} props.codigoComErro
 * @param {() => void} props.aoSairDoCodigo
 * @param {React.Ref} props.campoRef
 */
export default function PainelDeCor({ cor, aoMudar, codigo, aoDigitar, codigoComErro, aoSairDoCodigo, campoRef }) {
  const canais = rgbDe(cor);
  const comCanal = (indice, valor) => hexDe(canais.map((v, i) => (i === indice ? valor : v)));
  const mudar = (nova) => { aoDigitar(null); aoMudar(nova); };
  const digitar = (e) => {
    const nova = normalizarCor(e.target.value);
    aoDigitar(nova ? null : e.target.value);
    if (nova) aoMudar(nova);
  };

  return (
    <Grade>
      <Coluna>
        <Espectro cor={cor} aoMudar={mudar} />
        <Nota id="espectro-dica">Toque, arraste ou use as setas do teclado.</Nota>
      </Coluna>
      <Coluna>
        <div>
          {CANAIS.map((nome, i) => (
            <Canal key={nome} style={{ '--trilha': `linear-gradient(90deg, ${comCanal(i, 0)}, ${comCanal(i, 255)})` }}>
              <span>{nome}</span><span aria-hidden="true">{canais[i]}</span>
              <input type="range" min="0" max="255" value={canais[i]} aria-label={nome} onChange={(e) => mudar(comCanal(i, Number(e.target.value)))} />
            </Canal>
          ))}
        </div>
        <Codigo>
          <i aria-hidden="true" style={{ background: cor }} />
          <Campo rotulo="Código da cor" erro={codigoComErro && 'Use seis letras de A a F ou números, como #5aa5dc.'}>
            <input
              ref={campoRef} type="text" value={codigo ?? cor} autoComplete="off" autoCapitalize="none" spellCheck={false}
              onChange={digitar} onBlur={aoSairDoCodigo}
            />
          </Campo>
        </Codigo>
      </Coluna>
    </Grade>
  );
}
