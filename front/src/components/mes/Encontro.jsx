// Componente: Encontro
// Responsabilidade: os dois círculos da casa. A área de cada um é o que a pessoa pagou só para si mais
//   as contas da casa; o encontro deles é a casa. Quem usa sozinho vê o lugar da outra pessoa e o convite.
// Depende de: utils/encontro (geometria), utils/pessoas, components/base

import React, { useId } from 'react';
import { Link } from 'react-router-dom';
import styled, { keyframes } from 'styled-components';
import Botao from '../base/Botao';
import { Nota } from '../base/Texto';
import { DUR_CSS, EASE_CSS } from '../../motion/tokens';
import { fmtCurrency } from '../dashboard/dashboardUtils';
import { montarCirculos } from '../../utils/encontro';
import { corDe } from '../../utils/pessoas';

const daEsquerda = keyframes`from { transform: translateX(-46px); opacity: 0; }`;
const daDireita = keyframes`from { transform: translateX(46px); opacity: 0; }`;
const surgir = keyframes`from { opacity: 0; }`;

const Desenho = styled.svg`
  display: block; width: 100%; max-height: 330px; overflow: visible;
  .a { animation: ${daEsquerda} 0.7s ${EASE_CSS.out} both; }
  .b { animation: ${daDireita} 0.7s ${EASE_CSS.out} both; }
  .casa { animation: ${surgir} 0.4s 0.45s both; }
  g { transition: opacity ${DUR_CSS.base}; }
  text { text-anchor: middle; font: 500 25px var(--f-titulo); fill: var(--titulo); }
  text.rotulo { font: 600 15px var(--f-texto); fill: var(--titulo); }
  @media (prefers-reduced-motion: reduce) { .a, .b, .casa { animation: none; } g { transition: none; } }
`;
const Trio = styled.dl`
  display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--e2); margin: var(--e3) 0 0; text-align: center;
  > :first-child { text-align: left; } > :last-child { text-align: right; }
  dt { font-size: var(--t-mini); color: var(--apagado); overflow-wrap: anywhere; }
  dd { margin: 0; font: 500 var(--t-destaque) / 1.4 var(--f-titulo); color: var(--titulo); }
`;
const Rodape = styled.div`text-wrap: balance; display: grid; justify-items: center; gap: var(--e3); margin-top: var(--e4); text-align: center;`;

/** Um círculo cheio e o lugar vago ao lado. */
function Sozinha({ pessoa, total }) {
  return (
    <div>
      <Desenho viewBox="-10 -4 480 308" aria-hidden="true">
        <circle className="a" cx="150" cy="150" r="150" fill={corDe(pessoa)} />
        <circle className="casa" cx="310" cy="150" r="148" fill="none" stroke="var(--contorno)" strokeWidth="2" strokeDasharray="7 8" />
        <text className="rotulo" x="86" y="142">Já saiu</text>
        <text x="86" y="172">{fmtCurrency(total)}</text>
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
  const [a, b] = pessoas;
  if (!b) return <Sozinha pessoa={a} total={divisao.total} />;

  const { total, casa, so } = divisao;
  const c = montarCirculos({ a: so[a.id], b: so[b.id], casa });
  const opaco = (p) => ({ opacity: foco && foco !== p.id ? 0.28 : 1 });

  return (
    <div>
      {c ? (
        <Desenho viewBox={`-6 -4 ${c.largura + 12} ${c.altura + 8}`} aria-hidden="true">
          <clipPath id={recorte}><circle cx={c.xa} cy={c.y} r={c.ra} /></clipPath>
          <g style={opaco(a)}><circle className="a" cx={c.xa} cy={c.y} r={c.ra} fill={corDe(a)} /></g>
          <g style={opaco(b)}><circle className="b" cx={c.xb} cy={c.y} r={c.rb} fill={corDe(b)} /></g>
          <circle className="casa" cx={c.xb} cy={c.y} r={c.rb} fill="var(--casa)" clipPath={`url(#${recorte})`} />
          {c.cabeTexto && (
            <>
              <text className="rotulo" x={c.meio} y={c.y - 8}>Contas da casa</text>
              <text x={c.meio} y={c.y + 22}>{fmtCurrency(casa)}</text>
            </>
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
        <div><dt>Só {a.curto}</dt><dd>{fmtCurrency(so[a.id])}</dd></div>
        <div><dt>Contas da casa</dt><dd>{fmtCurrency(casa)}</dd></div>
        <div><dt>Só {b.curto}</dt><dd>{fmtCurrency(so[b.id])}</dd></div>
      </Trio>
      <Rodape>
        <Nota>
          Juntos, {fmtCurrency(total)}. Da casa são as contas fixas, a categoria Casa e o que sai de conta conjunta. O resto é de quem pagou.
        </Nota>
      </Rodape>
    </div>
  );
}
