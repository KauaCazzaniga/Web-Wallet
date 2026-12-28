// Componente: CorDaCasa
// Responsabilidade: escolher a cor da casa (EC-14): as prontas e a livre. O próprio site é a prévia, em todas as
//   telas; só vale para os dois depois de salvar, na barra que acompanha a pessoa (BarraDaPrevia).
// Depende de: EspacoContext, ThemeContext, components/base, styles (CORES_DA_CASA e amostras)

import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import styled from 'styled-components';
import { Check } from 'lucide-react';
import Painel from '../base/Painel';
import { Nota, TituloSecao } from '../base/Texto';
import BarraDaPrevia from './BarraDaPrevia';
import PainelDeCor from './PainelDeCor';
import { useCorDaCasa, useEspaco } from '../../contexts/EspacoContext';
import { ThemeContext } from '../../contexts/ThemeContext';
import { DUR_CSS, EASE_CSS } from '../../motion/tokens';
import { prefereMovimentoReduzido } from '../../motion/useReducedMotion';
import { CORES_DA_CASA, COR_INICIAL } from '../../styles/tokens';
import { RODA, ajusteDaCor, amostraDe } from '../../styles/paleta';
import { TOM_NA_CASA } from '../../utils/pessoas';

const Prontas = styled.fieldset`
  display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: var(--e3); min-width: 0; margin: var(--e4) 0 0; padding: 0; border: 0;
  legend { padding: 0 0 var(--e2); font-weight: 700; color: var(--titulo); }
  @media (max-width: 900px) { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  @media (max-width: 760px) {
    gap: var(--e2);
    /* A última sobra sozinha na linha: fica baixa, com a roda ao lado do nome. */
    > :last-child { grid-column: 1 / -1; grid-template: 56px / auto auto; place-content: center; align-items: center; }
  }
`;
/** O cartão inteiro é o alvo: o rádio cobre tudo, transparente. */
const Opcao = styled.label`
  position: relative; display: grid; grid-template-rows: 64px auto; border-radius: var(--raio); overflow: hidden; cursor: pointer;
  box-shadow: inset 0 0 0 1px var(--linha); -webkit-tap-highlight-color: transparent;
  input { position: absolute; inset: 0; z-index: 1; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: inherit; }
  svg.amostra { display: block; width: 100%; height: 100%; }
  svg.amostra g { transform-origin: center; transition: transform ${DUR_CSS.base} ${EASE_CSS.mola}; }
  > span { padding: 7px 6px 9px; font-size: var(--t-mini); font-weight: 600; line-height: 1.3; text-align: center; color: var(--titulo); }
  &::after { content: ''; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; }
  &:has(input:checked)::after { box-shadow: inset 0 0 0 3px var(--acao); }
  &:has(input:focus-visible) { outline: 3px solid var(--acao); outline-offset: 2px; }
  &:has(input:disabled) { opacity: 0.6; cursor: not-allowed; }
  @media (hover: hover) {
    &:hover:not(:has(input:checked)):not(:has(input:disabled))::after { box-shadow: inset 0 0 0 2px var(--contorno); }
    @media (prefers-reduced-motion: no-preference) { &:hover svg.amostra g { transform: scale(1.1); } }
  }
  @media (prefers-reduced-motion: reduce) { svg.amostra g { transition: none; } }
  @media (forced-colors: active) { &:has(input:checked) { outline: 3px solid Highlight; } }
`;
const Marcada = styled.i`
  position: absolute; top: 8px; right: 8px; display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%;
  background: var(--acao); color: var(--acao-texto);
`;
const Roda = styled.span`
  display: grid; place-items: center; && { padding: 0; }
  i { width: 36px; height: 36px; border-radius: 50%; background: ${RODA}; box-shadow: inset 0 0 0 1px var(--contorno); }
`;
/** A margem de rolagem desconta a barra de salvar e a navegação do celular. */
const Livre = styled.div`margin-top: var(--e5); scroll-margin: 80px 0 110px; @media (max-width: 760px) { scroll-margin-bottom: 190px; }`;
const Tons = styled.p`
  && { display: flex; align-items: center; gap: var(--e2) var(--e3); margin: var(--e4) 0 0; }
  i { flex: none; width: 24px; height: 24px; border-radius: 50%; box-shadow: inset 0 0 0 1px var(--contorno); }
`;
/** Os dois círculos da casa com as cores que o site vai ter. */
const Amostra = ({ fundo, a, b, encontro }) => (
  <svg className="amostra" viewBox="0 0 120 64" aria-hidden="true">
    <rect x="-300" y="-100" width="720" height="264" fill={fundo} />
    <g>
      <circle cx="49" cy="32" r="20" fill={a} /><circle cx="71" cy="32" r="20" fill={b} />
      <path d="M60 15.3a20 20 0 0 1 0 33.4a20 20 0 0 1 0 -33.4Z" fill={encontro} />
    </g>
  </svg>
);

export default function CorDaCasa() {
  const { pessoas, outra } = useEspaco();
  const { isDark } = useContext(ThemeContext);
  const { corNoSite, salvandoCor, experimentar } = useCorDaCasa();
  const tema = isDark ? 'escuro' : 'claro';
  const amostras = useMemo(() => CORES_DA_CASA.map(({ cor }) => amostraDe(cor, tema)), [tema]);

  const [abriuLivre, setAbriuLivre] = useState(false);
  const [codigo, setCodigo] = useState(null);
  const [codigoComErro, setCodigoComErro] = useState(false);
  const tituloRef = useRef(null);
  const campoRef = useRef(null);
  const livreRef = useRef(null);

  // O painel livre abre embaixo da dobra no celular.
  useEffect(() => {
    if (abriuLivre) livreRef.current?.scrollIntoView({ block: 'nearest', behavior: prefereMovimentoReduzido() ? 'instant' : 'smooth' });
  }, [abriuLivre]);

  const livre = abriuLivre || !CORES_DA_CASA.some(({ cor }) => cor === corNoSite);
  const ajuste = livre ? ajusteDaCor(corNoSite, tema) : null;

  const digitar = (texto) => { setCodigo(texto); setCodigoComErro(false); };
  const escolherPronta = (cor) => { setAbriuLivre(false); digitar(null); experimentar(cor); };
  const abrirLivre = () => { setAbriuLivre(true); if (corNoSite === null) experimentar(COR_INICIAL); };
  /** Volta ao que está guardado. O foco vai ao título, porque o botão usado some da tela. */
  const encerrar = () => { setAbriuLivre(false); digitar(null); tituloRef.current?.focus({ preventScroll: true }); };
  /** Um código pela metade não é a cor que está na tela: salvar aqui guardaria outra. */
  const conferirCodigo = () => {
    if (codigo === null) return true;
    setCodigoComErro(true);
    campoRef.current?.focus();
    return false;
  };
  const noTom = (p) => `${p.curto} no ${TOM_NA_CASA[p.tom]}`;

  return (
    <Painel aria-labelledby="cor-da-casa">
      <TituloSecao id="cor-da-casa" ref={tituloRef} tabIndex={-1}>A cor da casa</TituloSecao>
      <p style={{ margin: '4px 0 0' }}>{outra ? 'Uma cor só, para os dois. O site inteiro muda com ela.' : 'O site inteiro muda com ela.'}</p>
      <Prontas disabled={salvandoCor}>
        <legend>Cores prontas</legend>
        {CORES_DA_CASA.map(({ nome, cor }, i) => (
          <Opcao key={nome}>
            <input type="radio" name="cor-da-casa" checked={!livre && corNoSite === cor} onChange={() => escolherPronta(cor)} />
            <Amostra {...amostras[i]} />
            <span>{nome}</span>
            {!livre && corNoSite === cor && <Marcada aria-hidden="true"><Check size={14} strokeWidth={3} /></Marcada>}
          </Opcao>
        ))}
        <Opcao>
          <input type="radio" name="cor-da-casa" checked={livre} onChange={abrirLivre} />
          <Roda aria-hidden="true"><i /></Roda>
          <span>Outra cor</span>
          {livre && <Marcada aria-hidden="true"><Check size={14} strokeWidth={3} /></Marcada>}
        </Opcao>
      </Prontas>

      {livre && corNoSite && (
        <Livre ref={livreRef} inert={salvandoCor}>
          <PainelDeCor
            cor={corNoSite} aoMudar={experimentar} campoRef={campoRef}
            codigo={codigo} aoDigitar={digitar} codigoComErro={codigoComErro} aoSairDoCodigo={() => setCodigoComErro(codigo !== null)}
          />
        </Livre>
      )}
      <div role="status">
        {ajuste && (
          <Tons>
            <i aria-hidden="true" style={{ background: 'var(--acao)' }} />
            Botões e textos usam um tom mais {ajuste}, para dar para ler.
          </Tons>
        )}
      </div>
      {corNoSite && (
        <Nota style={{ marginTop: 16 }}>
          {outra
            ? `Cada um fica com um tom dela: ${pessoas.map(noTom).join(' e ')}. Para trocar, veja O jeito de cada um.`
            : 'Os seus gastos aparecem num tom dela.'}
        </Nota>
      )}
      <BarraDaPrevia podeSalvar={conferirCodigo} aoEncerrar={encerrar} />
    </Painel>
  );
}
