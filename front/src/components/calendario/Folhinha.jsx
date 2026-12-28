// Componente: Folhinha
// Responsabilidade: o mês em semanas, com o que cai em cada dia, e a troca de mês. No computador o nome aparece
//   dentro do dia; no celular, só a marca de cor. Tocar em um dia mostra o que há nele.
// Depende de: components/base, utils/vencimentos, utils/pessoas, motion

import React, { useRef } from 'react';
import styled, { css, keyframes } from 'styled-components';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import Botao, { BotaoIcone } from '../base/Botao';
import { SoLeitor, TituloSecao } from '../base/Texto';
import { formatarCompetencia } from '../dashboard/dashboardUtils';
import { comMouse, onda } from '../../motion/efeitos';
import { DUR_CSS, EASE_CSS } from '../../motion/tokens';
import { corDe, marcaDe } from '../../utils/pessoas';
import { diaPorExtenso } from '../../utils/lancamentos';
import { mudarMes, semanasDoMes } from '../../utils/vencimentos';

const virar = keyframes`from { opacity: 0; transform: translateY(-8px); }`;
const Folha = styled.section`
  border-radius: var(--raio-maior); background: var(--superficie); box-shadow: inset 0 0 0 1px var(--linha); overflow: hidden;
`;
const Cabeca = styled.div`
  display: flex; align-items: center; gap: var(--e2); padding: 10px 12px 10px 20px; background: var(--acao-suave);
  h2 { margin-right: auto; }
  @media (max-width: 760px) { padding: 6px 6px 6px 16px; h2 { font-size: var(--t-destaque); } }
`;
const Tabela = styled.table`
  width: 100%; table-layout: fixed; border-collapse: collapse; animation: ${virar} ${DUR_CSS.base} ${EASE_CSS.out};
  @media (prefers-reduced-motion: reduce) { animation: none; }
  th { padding: 10px 0 6px; font: 600 var(--t-mini) / 1.3 var(--f-texto); color: var(--apagado); }
  td { padding: 0; border-top: 1px solid var(--linha); vertical-align: top; }
  td + td { border-left: 1px solid var(--linha); }
  @media (max-width: 760px) { td, td + td { border: 0; } }
`;
const Dia = styled.button`
  display: flex; flex-direction: column; align-items: stretch; gap: 4px; width: 100%; min-height: 96px; padding: 6px; border: 0;
  background: none; color: var(--texto); font: 400 var(--t-mini) / 1.3 var(--f-texto); text-align: left; cursor: pointer;
  transition: background ${DUR_CSS.fast}; -webkit-tap-highlight-color: transparent;
  ${onda('var(--acao)')}
  ${comMouse`&:hover { background: var(--acao-suave); }`}
  ${(p) => p.$passou && css`> b { color: var(--apagado); }`}
  &[aria-pressed='true'] { background: var(--acao-suave); box-shadow: inset 0 0 0 2px var(--acao); }
  &:focus-visible { outline-offset: -3px; }
  @media (max-width: 760px) { align-items: center; gap: 3px; min-height: 52px; padding: 4px 0; &[aria-pressed='true'] { border-radius: var(--raio-menor); } }
`;
const Numero = styled.b`
  display: grid; place-items: center; width: 28px; height: 28px; border-radius: 50%; font: 500 var(--t-corpo) / 1 var(--f-titulo); color: var(--titulo);
  ${(p) => p.$hoje && css`&& { background: var(--mistura); color: var(--tinta); font-weight: 600; }`}
`;
/** O nome dentro do dia. Só no computador. */
const Etiqueta = styled.span`
  display: flex; align-items: center; gap: 3px; min-width: 0; padding: 2px 6px; border-radius: 6px; color: var(--titulo);
  background: ${(p) => p.$fundo}; box-shadow: inset 0 0 0 1px ${(p) => p.$borda};
  > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  svg { flex: none; }
  @media (max-width: 760px) { display: none; }
`;
const Resto = styled.span`padding-left: 6px; color: var(--apagado); @media (max-width: 760px) { display: none; }`;
const Pontos = styled.span`
  display: none; gap: 3px; min-height: 9px;
  i { width: 9px; height: 9px; border-radius: 50%; } i.pago { background: none !important; }
  @media (max-width: 760px) { display: flex; }
`;
const Legenda = styled.ul`
  display: flex; flex-wrap: wrap; gap: 4px 18px; margin: 0; padding: 12px 20px 14px; list-style: none; border-top: 1px solid var(--linha);
  font-size: var(--t-mini); color: var(--texto);
  li { display: inline-flex; align-items: center; gap: 6px; } i { width: 11px; height: 11px; border-radius: 50%; }
  @media (max-width: 760px) { padding: 10px 16px 12px; }
`;

const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const NO_DIA = 2;
const PASSOS = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

/** @param {{ item: object }} props - `pessoa` nula é o que não é do mural: assinatura e fatura */
const Marca = ({ item: { nome, pessoa, pago } }) => (
  <Etiqueta $fundo={pessoa && !pago ? corDe(pessoa, 'suave') : 'transparent'} $borda={pessoa ? corDe(pessoa, 'forte') : 'var(--linha)'}>
    {pago && <Check size={13} strokeWidth={2.6} />}<span>{nome}</span>
  </Etiqueta>
);

/**
 * @param {object} props
 * @param {string} props.mes  - "YYYY-MM"
 * @param {string} props.hoje - "YYYY-MM-DD"
 * @param {string} props.escolhido - dia aberto, ou ''
 * @param {Record<string, Array<{ chave, nome, pessoa, pago }>>} props.porDia
 * @param {Array<{ nome: string, pessoa: object|null }>} props.legenda
 * @param {(mes: string) => void} props.aoMudarMes
 * @param {(dia: string) => void} props.aoEscolher
 */
export default function Folhinha({ mes, hoje, escolhido, porDia, legenda, aoMudarMes, aoEscolher }) {
  const tabela = useRef(null);
  const semanas = semanasDoMes(mes);
  const dias = semanas.flat().filter(Boolean);
  // Uma parada só no Tab; dentro do mês, as setas.
  const parada = escolhido || (dias.includes(hoje) ? hoje : dias[0]);

  const andar = (e) => {
    const atual = dias.indexOf(e.target.dataset?.dia);
    const alvo = e.key === 'Home' ? 0 : e.key === 'End' ? dias.length - 1 : PASSOS[e.key] ? atual + PASSOS[e.key] : -1;
    if (atual < 0 || !dias[alvo]) return;
    e.preventDefault();
    tabela.current.querySelector(`[data-dia="${dias[alvo]}"]`).focus();
  };
  const descrever = (dia) => {
    const itens = porDia[dia] || [];
    const nomes = itens.map((i) => (i.pago ? `${i.nome}, pago` : i.nome)).join('; ');
    return `${diaPorExtenso(dia, hoje)}${dia === hoje ? ', hoje' : ''}${nomes ? `: ${nomes}` : ''}`;
  };

  return (
    <Folha aria-labelledby="folhinha">
      <Cabeca>
        <TituloSecao id="folhinha" aria-live="polite">{formatarCompetencia(mes)}</TituloSecao>
        {mes !== hoje.slice(0, 7) && <Botao $variante="texto" onClick={() => aoMudarMes(hoje.slice(0, 7))}>Voltar para hoje</Botao>}
        <BotaoIcone aria-label="Mês anterior" onClick={() => aoMudarMes(mudarMes(mes, -1))}><ChevronLeft size={22} aria-hidden="true" /></BotaoIcone>
        <BotaoIcone aria-label="Próximo mês" onClick={() => aoMudarMes(mudarMes(mes, 1))}><ChevronRight size={22} aria-hidden="true" /></BotaoIcone>
      </Cabeca>
      <Tabela key={mes} ref={tabela} aria-labelledby="folhinha" onKeyDown={andar}>
        <thead>
          <tr>{SEMANA.map((d) => <th key={d} scope="col"><span aria-hidden="true">{d.slice(0, 3)}</span><SoLeitor>{d}</SoLeitor></th>)}</tr>
        </thead>
        <tbody>
          {semanas.map((semana, i) => (
            <tr key={i}>
              {semana.map((dia, casa) => (dia ? (
                <td key={dia}>
                  <Dia
                    type="button" data-dia={dia} tabIndex={dia === parada ? 0 : -1} aria-pressed={dia === escolhido} aria-label={descrever(dia)}
                    aria-current={dia === hoje ? 'date' : undefined} $passou={dia < hoje} onClick={() => aoEscolher(dia === escolhido ? '' : dia)}
                  >
                    <Numero $hoje={dia === hoje}>{Number(dia.slice(8))}</Numero>
                    {(porDia[dia] || []).slice(0, NO_DIA).map((item) => <Marca key={item.chave} item={item} />)}
                    {porDia[dia]?.length > NO_DIA && <Resto>mais {porDia[dia].length - NO_DIA}</Resto>}
                    <Pontos>{(porDia[dia] || []).slice(0, 3).map((item) => <i key={item.chave} className={item.pago ? 'pago' : undefined} style={marcaDe(item.pessoa)} />)}</Pontos>
                  </Dia>
                </td>
              ) : <td key={casa} />))}
            </tr>
          ))}
        </tbody>
      </Tabela>
      <Legenda>
        {legenda.map(({ nome, pessoa }) => <li key={nome}><i style={marcaDe(pessoa)} aria-hidden="true" />{nome}</li>)}
      </Legenda>
    </Folha>
  );
}
