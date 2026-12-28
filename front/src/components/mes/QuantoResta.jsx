// Componente: QuantoResta
// Responsabilidade: a resposta da tela Mês: quanto ainda dá para gastar, quanto isso dá por dia e a
//   barra do limite, dividida por pessoa, com o que ainda vai cair hachurado.
// Depende de: utils/mes (contas prontas), utils/pessoas, components/base

import { Link } from 'react-router-dom';
import styled, { keyframes } from 'styled-components';
import Botao from '../base/Botao';
import { marcaTexto } from '../../motion/efeitos';
import { DUR_CSS, EASE_CSS } from '../../motion/tokens';
import { fmtCurrency } from '../dashboard/dashboardUtils';
import { fraseDoMes } from '../../utils/mes';
import { diaDaSemana } from '../../utils/lancamentos';
import { corDe } from '../../utils/pessoas';

const encher = keyframes`from { transform: scaleX(0); }`;
const chegar = keyframes`from { opacity: 0; transform: translateY(14px); }`;

const Frase = styled.h1`
  margin: 0; font: 400 var(--t-destaque) / 1.4 var(--f-texto); color: var(--texto); text-wrap: balance;
`;
const Livre = styled.span`
  display: block; margin: var(--e2) 0 var(--e3); font: 500 var(--t-livre) / 1 var(--f-titulo); letter-spacing: -0.03em;
  color: ${(p) => (p.$alerta ? 'var(--negativo)' : 'var(--titulo)')}; white-space: nowrap;
  small { font-size: 0.45em; letter-spacing: 0; }
  animation: ${chegar} ${DUR_CSS.slow} ${EASE_CSS.out};
  @media (prefers-reduced-motion: reduce) { animation: none; }
  /* Valor de seis dígitos ou mais precisa caber na tela do celular. */
  ${(p) => p.$longo && 'font-size: calc(var(--t-livre) * 0.78);'}
`;
const Barra = styled.div`
  position: relative; margin: var(--e5) 0 var(--e3); height: 14px; border-radius: 7px; overflow: hidden;
  background: var(--superficie); box-shadow: inset 0 0 0 1px var(--contorno);
  > div {
    display: flex; gap: 2px; height: 100%; transform-origin: left;
    animation: ${encher} ${DUR_CSS.slow} ${EASE_CSS.out};
    @media (prefers-reduced-motion: reduce) { animation: none; }
  }
  > span { position: absolute; inset-block: 0; width: 3px; margin-left: -1px; background: var(--titulo); }
`;
const PorDia = styled.strong`font: 600 var(--t-destaque) var(--f-titulo); color: var(--titulo); ${marcaTexto}`;
const HACHURA = 'repeating-linear-gradient(135deg, var(--titulo) 0 1.5px, transparent 1.5px 5px)';
const Parte = styled.i`flex: ${(p) => p.$parte} 0 0; background: ${(p) => p.$fundo}; transition: opacity ${DUR_CSS.base};`;
const Legenda = styled.dl`
  display: flex; flex-wrap: wrap; gap: var(--e3) var(--e5); margin: 0;
  > div { transition: opacity ${DUR_CSS.base}; }
  dt { display: flex; align-items: center; gap: 6px; font-size: var(--t-mini); color: var(--apagado); }
  dt i { transition: transform ${DUR_CSS.base} ${EASE_CSS.mola}; }
  @media (hover: hover) and (prefers-reduced-motion: no-preference) { > div:hover dt i { transform: scale(1.4) rotate(12deg); } }
  dt i { width: 12px; height: 12px; border-radius: 4px; box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--titulo) 25%, transparent); }
  dd { margin: 0; font: 500 17px / 1.4 var(--f-titulo); color: var(--titulo); }
`;
const Acao = styled.div`margin-top: var(--e3); > .discreto { margin-left: calc(-1 * var(--e2)); }`;

/** "R$ 1.234,56" com o cifrão e os centavos menores. */
const ValorGrande = ({ valor, alerta }) => {
  const [inteiro, centavos] = fmtCurrency(valor).replace(/^R\$\s*/, '').split(',');
  return <Livre $alerta={alerta} $longo={inteiro.length > 6}><small>R$</small> {inteiro}<small>,{centavos}</small></Livre>;
};

/**
 * @param {object} props
 * @param {object} props.conta        - de `quantoDaParaGastar`
 * @param {Record<string, number>} props.pago - de `dividirGastos`
 * @param {object[]} props.pessoas
 * @param {object|null} props.mural    - de `reservarMural`
 * @param {() => void} props.aoDefinirLimite
 */
export default function QuantoResta({ conta, pago, pessoas, mes, hoje, mural, aoDefinirLimite }) {
  const { limite, gasto, previsto, porDia, ultimoDia } = conta;
  const dois = pessoas.length > 1;
  const { frase, valor, tom } = fraseDoMes({ conta, mes, hoje, dois });
  const ehFuturo = mes > hoje.slice(0, 7);
  const base = Math.max(limite || 0, gasto + previsto);
  const comBarra = limite !== null && !ehFuturo && base > 0;
  const partes = pessoas.map((p) => ({ pessoa: p, valor: Math.max(0, pago[p.id] || 0) }));

  return (
    <div>
      <Frase>{frase} <ValorGrande valor={valor} alerta={tom === 'alerta'} /></Frase>
      {porDia !== null && (
        <p><PorDia>{fmtCurrency(porDia)}</PorDia> por dia até {diaDaSemana(ultimoDia)}, dia {Number(ultimoDia.slice(8))}</p>
      )}
      {mural && (
        <p>
          Reservando <strong>{fmtCurrency(mural.reservado)}</strong> das <Link to="/calendario">contas do mural</Link> ainda não marcadas como
          pagas, {mural.sobra < 0 ? 'faltam' : 'sobram'} <strong>{fmtCurrency(Math.abs(mural.sobra))}</strong>.
          {mural.semValor > 0 && ` ${mural.semValor === 1 ? 'Uma conta sem valor ficou de fora.' : `${mural.semValor} contas sem valor ficaram de fora.`}`}
        </p>
      )}
      {ehFuturo && <p>São as compras parceladas que já estão certas no cartão. O resto do mês ainda não aconteceu.</p>}
      {limite === null && !ehFuturo && (
        <>
          <p>Ainda não há um limite para o mês. Com ele, esta tela mostra quanto dá para gastar por dia.</p>
          <Acao><Botao onClick={aoDefinirLimite}>Definir limite</Botao></Acao>
        </>
      )}
      {comBarra && (
        <>
          <Barra aria-hidden="true">
            <div>
              {partes.filter((x) => x.valor > 0).map((x) => <Parte key={x.pessoa.id} $parte={x.valor} $fundo={corDe(x.pessoa, 'vivo')} />)}
              {previsto > 0 && <Parte $parte={previsto} $fundo={HACHURA} />}
              <Parte $parte={Math.max(0, base - gasto - previsto)} $fundo="none" />
            </div>
            {base > limite && <span style={{ left: `${(limite / base) * 100}%` }} />}
          </Barra>
          <Legenda>
            {dois ? partes.map((x) => (
              <div key={x.pessoa.id}><dt><i style={{ background: corDe(x.pessoa, 'vivo') }} />{x.pessoa.curto} gastou</dt><dd>{fmtCurrency(pago[x.pessoa.id])}</dd></div>
            )) : <div><dt><i style={{ background: corDe(pessoas[0], 'vivo') }} />Já gastou</dt><dd>{fmtCurrency(gasto)}</dd></div>}
            {previsto > 0 && <div><dt><i style={{ background: HACHURA }} />Ainda vai cair</dt><dd>{fmtCurrency(previsto)}</dd></div>}
            <div><dt>{dois ? 'Limite da casa' : 'Limite do mês'}</dt><dd>{fmtCurrency(limite)}</dd></div>
          </Legenda>
          <Acao><Botao className="discreto" $variante="texto" onClick={aoDefinirLimite}>Mudar limites</Botao></Acao>
        </>
      )}
    </div>
  );
}
