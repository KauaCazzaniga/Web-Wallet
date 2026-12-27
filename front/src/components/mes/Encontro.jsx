// Componente: Encontro
// Responsabilidade: os dois círculos da casa. A área de cada um é o que a pessoa pagou só para si mais
//   as contas da casa; o encontro deles é a casa, clara, com a borda de cada um. Quem usa sozinho vê o
//   lugar da outra pessoa e o convite. Passar o mouse ou tocar numa parte realça a parte e o valor dela.
// Depende de: utils/encontro (geometria), utils/pessoas, components/base

import React, { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import styled, { keyframes } from 'styled-components';
import Botao from '../base/Botao';
import { Nota } from '../base/Texto';
import { DUR_CSS, EASE_CSS } from '../../motion/tokens';
import { fmtCurrency } from '../dashboard/dashboardUtils';
import { contornoDoEncontro, montarCirculos } from '../../utils/encontro';
import { corDe } from '../../utils/pessoas';

const daEsquerda = keyframes`from { transform: translateX(-46px); opacity: 0; }`;
const daDireita = keyframes`from { transform: translateX(46px); opacity: 0; }`;
const surgir = keyframes`from { opacity: 0; }`;
const tracar = keyframes`from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; }`;

const Desenho = styled.svg`
  display: block; width: 100%; max-height: 330px; overflow: visible;
  .a { animation: ${daEsquerda} 0.7s ${EASE_CSS.out} both; }
  .b { animation: ${daDireita} 0.7s ${EASE_CSS.out} both; }
  .casa { animation: ${surgir} 0.4s 0.45s both; }
  .contorno {
    fill: none; stroke-width: 4; stroke-linecap: round; stroke-dasharray: 1; pointer-events: none;
    animation: ${tracar} 0.9s 0.6s ${EASE_CSS.inOut} both;
  }
  .parte { transition: opacity ${DUR_CSS.base}, transform ${DUR_CSS.slow} ${EASE_CSS.mola}; transform-box: fill-box; transform-origin: center; }
  .casa-inteira.acesa { transform: scale(1.025); }
  .legenda { pointer-events: none; }
  text { text-anchor: middle; font: 500 25px var(--f-titulo); fill: var(--titulo); }
  && text.sobre { fill: var(--tinta); }
  text.rotulo { font: 600 15px var(--f-texto); fill: var(--titulo); }
  @media (prefers-reduced-motion: reduce) {
    .a, .b, .casa, .contorno { animation: none; } .parte { transition: none; } .casa-inteira.acesa { transform: none; }
  }
`;
const Trio = styled.dl`
  display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--e2); margin: var(--e3) 0 0; text-align: center;
  > :first-child { text-align: left; } > :last-child { text-align: right; }
  > div { position: relative; padding-top: 10px; transition: opacity ${DUR_CSS.base}; }
  > div.apagada { opacity: 0.6; }
  > div::before {
    content: ''; position: absolute; top: 0; left: 0; width: 34px; height: 4px; border-radius: 2px; background: var(--cor);
    transition: transform ${DUR_CSS.base} ${EASE_CSS.mola}; transform-origin: left;
  }
  > :nth-child(2)::before { left: calc(50% - 17px); transform-origin: center; }
  > :last-child::before { left: auto; right: 0; transform-origin: right; }
  > div.acesa::before { transform: scaleX(1.9); }
  @media (prefers-reduced-motion: reduce) { > div, > div::before { transition: none; } }
  dt { font-size: var(--t-mini); color: var(--apagado); overflow-wrap: anywhere; }
  dd { margin: 0; font: 500 var(--t-destaque) / 1.4 var(--f-titulo); color: var(--titulo); }
`;
const Rodape = styled.div`text-wrap: balance; display: grid; justify-items: center; gap: var(--e3); margin-top: var(--e4); text-align: center;`;

/** Um círculo cheio e o lugar vago ao lado. */
function Sozinha({ pessoa, total }) {
  return (
    <div>
      <Desenho viewBox="-10 -4 480 308" aria-hidden="true">
        <circle className="a" cx="150" cy="150" r="150" fill={corDe(pessoa, 'vivo')} />
        <circle className="casa" cx="310" cy="150" r="148" fill="none" stroke="var(--contorno)" strokeWidth="2" strokeDasharray="7 8" />
        <text className="rotulo sobre" x="86" y="142">Já saiu</text>
        <text className="sobre" x="86" y="172">{fmtCurrency(total)}</text>
      </Desenho>
      <Rodape>
        <p>Divide a casa com alguém? Convide a pessoa e vejam as contas dos dois juntas.</p>
        <Botao as={Link} to="/casa">Formar a nossa casa</Botao>
      </Rodape>
    </div>
  );
}

/**
 * @param {object} props
 * @param {object[]} props.pessoas
 * @param {{ total, casa, so }} props.divisao - de `dividirGastos`
 * @param {string} [props.foco] - ID da pessoa filtrada: o círculo da outra fica esmaecido
 */
export default function Encontro({ pessoas, divisao, foco = '' }) {
  const recorte = useId();
  const mistura = useId();
  const [realce, setRealce] = useState('');
  const [a, b] = pessoas;
  if (!b) return <Sozinha pessoa={a} total={divisao.total} />;

  const { total, casa, so } = divisao;
  const c = montarCirculos({ a: so[a.id], b: so[b.id], casa });
  const contorno = c && casa > 0 ? contornoDoEncontro(c) : null;
  const opacidade = (id) => ((foco && foco !== id) || (realce && realce !== id && realce !== 'casa') ? 0.28 : 1);
  // Só reforço visual: os três valores já estão escritos embaixo.
  const parte = (id) => ({
    onPointerEnter: () => setRealce(id), onPointerLeave: () => setRealce(''),
    className: `parte${id === 'casa' ? ' casa-inteira' : ''}${realce === id ? ' acesa' : realce ? ' apagada' : ''}`,
  });

  return (
    <div>
      {c ? (
        <Desenho viewBox={`-6 -4 ${c.largura + 12} ${c.altura + 8}`} aria-hidden="true">
          <clipPath id={recorte}><circle cx={c.xa} cy={c.y} r={c.ra} /></clipPath>
          <linearGradient id={mistura}>
            <stop offset="0.1" stopColor={corDe(a, 'fundo')} /><stop offset="0.5" stopColor="var(--superficie)" /><stop offset="0.9" stopColor={corDe(b, 'fundo')} />
          </linearGradient>
          <g style={{ opacity: opacidade(a.id) }} {...parte(a.id)}><circle className="a" cx={c.xa} cy={c.y} r={c.ra} fill={corDe(a, 'vivo')} /></g>
          <g style={{ opacity: opacidade(b.id) }} {...parte(b.id)}><circle className="b" cx={c.xb} cy={c.y} r={c.rb} fill={corDe(b, 'vivo')} /></g>
          <g {...parte('casa')}>
            <circle className="casa" cx={c.xb} cy={c.y} r={c.rb} fill={`url(#${mistura})`} clipPath={`url(#${recorte})`} />
            {contorno && <path className="contorno" d={contorno.b} stroke={corDe(b, 'forte')} pathLength="1" />}
            {contorno && <path className="contorno" d={contorno.a} stroke={corDe(a, 'forte')} pathLength="1" />}
          </g>
          {c.cabeTexto && (
            <g className="legenda">
              <text className="rotulo" x={c.meio} y={c.y - 8}>Contas da casa</text>
              <text x={c.meio} y={c.y + 22}>{fmtCurrency(casa)}</text>
            </g>
          )}
        </Desenho>
      ) : (
        <Desenho viewBox="-10 -4 480 308" aria-hidden="true">
          <circle cx="150" cy="150" r="148" fill="none" stroke={corDe(a, 'forte')} strokeWidth="2" strokeDasharray="7 8" />
          <circle cx="310" cy="150" r="148" fill="none" stroke={corDe(b, 'forte')} strokeWidth="2" strokeDasharray="7 8" />
          <text className="rotulo" x="230" y="155">Nada gasto ainda</text>
        </Desenho>
      )}
      <Trio>
        <div {...parte(a.id)} style={{ '--cor': corDe(a, 'forte') }}><dt>Só {a.curto}</dt><dd>{fmtCurrency(so[a.id])}</dd></div>
        <div {...parte('casa')} style={{ '--cor': 'var(--mistura-fina)' }}><dt>Contas da casa</dt><dd>{fmtCurrency(casa)}</dd></div>
        <div {...parte(b.id)} style={{ '--cor': corDe(b, 'forte') }}><dt>Só {b.curto}</dt><dd>{fmtCurrency(so[b.id])}</dd></div>
      </Trio>
      <Rodape>
        <Nota>
          Juntos, {fmtCurrency(total)}. Da casa são as contas fixas, a categoria Casa e o que sai de conta conjunta. O resto é de quem pagou.
        </Nota>
      </Rodape>
    </div>
  );
}
