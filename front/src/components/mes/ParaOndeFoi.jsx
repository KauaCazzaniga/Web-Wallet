// Componente: ParaOndeFoi
// Responsabilidade: o gasto por categoria, em blocos que enchem até o limite ou em linhas, conforme o
//   jeito de quem está usando. Cada categoria leva aos lançamentos dela.
// Depende de: utils/mes (montarCategorias), utils/pessoas, components/base

import React from 'react';
import { Link } from 'react-router-dom';
import styled, { css, keyframes } from 'styled-components';
import IconeCategoria from '../base/IconeCategoria';
import { SoLeitor, Valor } from '../base/Texto';
import { DUR_CSS, EASE_CSS } from '../../motion/tokens';
import { fmtCurrency } from '../dashboard/dashboardUtils';
import { corDe } from '../../utils/pessoas';

const encher = keyframes`from { transform: scaleY(0.4); opacity: 0; }`;
const alongar = keyframes`from { transform: scaleX(0.4); opacity: 0; }`;
const semMovimento = css`@media (prefers-reduced-motion: reduce) { animation: none; }`;

const Blocos = styled.ul`
  display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 14px; margin: 0; padding: 0; list-style: none;
  @media (max-width: 760px) { grid-template-columns: 1fr 1fr; gap: 10px; }
  @media (max-width: 340px) { grid-template-columns: 1fr; }
`;
const Bloco = styled(Link)`
  position: relative; display: flex; flex-direction: column; min-height: 140px; height: 100%; padding: var(--e4); overflow: hidden;
  border-radius: var(--raio); background: var(--superficie); box-shadow: inset 0 0 0 1px var(--linha); color: var(--titulo); text-decoration: none;
  > * { position: relative; }
  &::after { content: ''; position: absolute; inset: 0; border-radius: inherit; box-shadow: inset 0 0 0 1px var(--linha); pointer-events: none; }
  &:hover::after { box-shadow: inset 0 0 0 2px var(--acao); }
  &:focus-visible { outline-offset: 2px; }
  @media (max-width: 760px) { padding: 13px; min-height: 126px; }
`;
const Nivel = styled.span`
  position: absolute; inset: auto 0 0 0; display: flex; transform-origin: bottom;
  animation: ${encher} 0.6s ${EASE_CSS.out}; ${semMovimento}
`;
const Nome = styled.span`
  display: flex; align-items: flex-start; gap: var(--e2); font-weight: 600; line-height: 1.3; color: var(--titulo); overflow-wrap: anywhere; min-width: 0;
  svg { flex: none; }
`;
const Gasto = styled(Valor)`
  margin-top: auto; padding-top: var(--e2); font-size: 23px;
  @media (max-width: 760px) { font-size: 20px; }
`;
const Situacao = styled.small`
  font-size: var(--t-mini); color: ${(p) => (p.$passou ? 'var(--negativo)' : 'var(--titulo)')}; font-weight: ${(p) => (p.$passou ? 700 : 400)};
`;

const Linhas = styled.ul`margin: 0; padding: 0; list-style: none;`;
const Linha = styled(Link)`
  display: grid; grid-template-columns: minmax(0, 170px) minmax(0, 1fr) auto; gap: 4px var(--e4); align-items: center;
  min-height: 60px; padding: 10px 0; border-top: 1px solid var(--linha); color: var(--texto); text-decoration: none;
  &:hover ${Nome} { color: var(--acao); }
  > :last-child { text-align: right; min-width: 118px; }
  small { display: block; color: ${(p) => (p.$passou ? 'var(--negativo)' : 'var(--apagado)')}; }
  @media (max-width: 760px) {
    grid-template-columns: minmax(0, 1fr) auto;
    > :nth-child(2) { grid-column: 1 / -1; order: 3; }
  }
`;
const Trilho = styled.span`
  display: block; height: 10px; border-radius: 5px; background: var(--trilho); overflow: hidden;
  > span { display: flex; gap: 2px; height: 100%; transform-origin: left; animation: ${alongar} ${DUR_CSS.slow} ${EASE_CSS.out}; ${semMovimento} }
`;

const situacao = ({ limite, resta }, comLimite) => {
  if (!comLimite) return '';
  if (limite === null) return 'Sem limite';
  return resta < 0 ? `Passou ${fmtCurrency(-resta)}` : `Resta ${fmtCurrency(resta)}`;
};

/** Faixas na cor de cada pessoa, na proporção do que ela pagou. */
const Faixas = ({ linha, pessoas, tom }) => pessoas
  .filter((p) => linha.porPessoa[p.id] > 0)
  .map((p) => <i key={p.id} style={{ flex: `${linha.porPessoa[p.id]} 0 0`, background: corDe(p, tom) }} />);

/** Lido por leitor de tela no lugar das cores: quem pagou quanto, quando foram as duas. */
const QuemPagou = ({ linha, pessoas }) => {
  const pagaram = pessoas.filter((p) => linha.porPessoa[p.id] > 0);
  if (pagaram.length < 2) return null;
  return <SoLeitor> ({pagaram.map((p) => `${p.curto} ${fmtCurrency(linha.porPessoa[p.id])}`).join(', ')})</SoLeitor>;
};

/**
 * @param {object} props
 * @param {object[]} props.categorias - de `montarCategorias`
 * @param {'blocos'|'linhas'} props.formato
 * @param {object[]} props.pessoas
 * @param {boolean} props.comLimite   - falso com filtro por pessoa: o limite é da casa
 * @param {(chave: string) => string} props.enderecoDe - para os lançamentos da categoria
 */
export default function ParaOndeFoi({ categorias, formato, pessoas, comLimite, enderecoDe }) {
  if (formato === 'blocos') {
    return (
      <Blocos>
        {categorias.map((c) => {
          // Sem limite para comparar, fica só um fundo de cor.
          const altura = comLimite && c.limite ? `${Math.max(0, Math.min(100, (c.gasto / c.limite) * 100))}%` : '10px';
          return (
            <li key={c.chave}>
              <Bloco to={enderecoDe(c.chave)}>
                <Nivel aria-hidden="true" style={{ height: altura }}><Faixas linha={c} pessoas={pessoas} tom="suave" /></Nivel>
                <Nome><IconeCategoria categoria={c.chave} />{c.nome}</Nome>
                <Gasto>{fmtCurrency(c.gasto)}<QuemPagou linha={c} pessoas={pessoas} /></Gasto>
                <Situacao $passou={comLimite && c.resta < 0}>{situacao(c, comLimite)}</Situacao>
              </Bloco>
            </li>
          );
        })}
      </Blocos>
    );
  }

  const maior = Math.max(1, ...categorias.map((c) => c.gasto));
  return (
    <Linhas>
      {categorias.map((c) => (
        <li key={c.chave}>
          <Linha to={enderecoDe(c.chave)} $passou={comLimite && c.resta < 0}>
            <Nome><IconeCategoria categoria={c.chave} />{c.nome}</Nome>
            <Trilho aria-hidden="true"><span style={{ width: `${Math.max(0, (c.gasto / maior) * 100)}%` }}><Faixas linha={c} pessoas={pessoas} tom="forte" /></span></Trilho>
            <span><Valor>{fmtCurrency(c.gasto)}</Valor><QuemPagou linha={c} pessoas={pessoas} /><small>{situacao(c, comLimite)}</small></span>
          </Linha>
        </li>
      ))}
    </Linhas>
  );
}
