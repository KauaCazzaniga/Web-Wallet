// Componente: CabeNoMes
// Responsabilidade: a pergunta da tela Mês, para experimentar: escolher um gasto e quem paga e ver quanto ainda sobra.
//   A conta é a mesma do app (limite, o que os dois gastaram e as assinaturas que faltam), com o mês de exemplo.
//   No celular, o resultado, o calendário e as sugestões cabem juntos em uma tela: tocar mostra o efeito nos dois.
// Depende de: components/inicio (base, exemplo), components/base (Avatar, Segmento, Texto), dashboardUtils (fmtCurrency)

import React, { useState } from 'react';
import styled from 'styled-components';
import { comMouse, comMovimento } from '../../motion/efeitos';
import { DUR_CSS, EASE_CSS } from '../../motion/tokens';
import Avatar from '../base/Avatar';
import Segmento from '../base/Segmento';
import { SoLeitor } from '../base/Texto';
import { fmtCurrency } from '../dashboard/dashboardUtils';
import { Aviso, Largura } from './base';
import { ANA, BETO, cabeNoMes, CONTAS, HOJE, LIMITE, PAGOU, PREVISTO, ULTIMO_DIA } from './exemplo';

const CELULAR = '@media (max-width: 680px)';
const Secao = styled.section`background: var(--superficie); padding-block: var(--secao);`;
const Topo = styled.div`
  display: grid; gap: var(--e4); max-width: 640px; margin-bottom: clamp(32px, 4vw, 56px);
  h2 { font-size: clamp(44px, 7vw, 96px); letter-spacing: -0.04em; }
`;
const Colunas = styled.div`
  display: grid; grid-template: auto 1fr / minmax(0, 1.35fr) minmax(0, 1fr); gap: var(--e5) clamp(36px, 6vw, 88px); align-items: start;
  ${CELULAR} { grid-template: none / minmax(0, 1fr); gap: 12px; }
`;
const Painel = styled.div`
  display: grid; gap: var(--e5);
  ${CELULAR} { gap: 12px; }
`;
const Resta = styled.div`
  p { line-height: 1.35; } b { display: block; font: 500 clamp(44px, 6.4vw, 84px) / 1.04 var(--f-titulo); letter-spacing: -0.035em; font-variant-numeric: tabular-nums; }
`;
/** Faixas uma sobre a outra, cada uma até onde a soma dela chega: mudar é só `scaleX`. */
const Barra = styled.div`
  position: relative; height: 34px; border-radius: 10px; overflow: hidden; background: var(--trilho); transform-origin: left;
  > i { position: absolute; inset: 0; transform-origin: left; ${comMovimento`transition: transform ${DUR_CSS.slow} ${EASE_CSS.out};`} }
  ${CELULAR} { height: 22px; border-radius: 8px; }
`;
const Legenda = styled.ul`
  display: flex; flex-wrap: wrap; gap: 6px 20px; margin-top: 12px; font-size: 15px;
  ${CELULAR} { gap: 0 16px; margin-top: 8px; }
  li { display: inline-flex; align-items: center; gap: 8px; } i { width: 12px; height: 12px; border-radius: 4px; }
`;
const Linha = styled.div`display: flex; flex-wrap: wrap; align-items: center; gap: var(--e3);`;
const Ideias = styled(Linha)`
  ${CELULAR} { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
`;
const Ideia = styled.button`
  min-height: 48px; padding: 8px 18px; border: 1.5px solid var(--contorno); border-radius: 24px; background: none; color: var(--titulo);
  font: 600 16px / 1.25 var(--f-texto); cursor: pointer; > i { font-style: normal; } ${comMovimento`transition: transform ${DUR_CSS.base} ${EASE_CSS.mola}, background ${DUR_CSS.fast};`}
  ${comMouse`&:hover { transform: translateY(-3px); background: var(--fundo); }`}
  &:active { transform: scale(0.97); }
  &[aria-pressed='true'] { border-color: var(--acao); background: var(--acao); color: var(--acao-texto); }
  ${CELULAR} { min-height: 56px; padding: 6px 4px; border-radius: 18px; > i { display: none; } > span { display: block; } }
`;
const Medida = styled.label`
  display: grid; gap: 4px;
  > span { display: flex; justify-content: space-between; gap: var(--e3); }
  output { font: 500 24px / 1.2 var(--f-titulo); color: var(--titulo); font-variant-numeric: tabular-nums; }
  input { width: 100%; height: 44px; margin: 0; accent-color: var(--acao); cursor: pointer; touch-action: pan-y; }
`;

/* No celular a folhinha se abre: o mês sobe para perto do resultado e a lista de contas desce para o fim. */
const Folhinha = styled.div`
  grid-area: 1 / 2 / span 2; padding: 22px 22px 24px; border-radius: 6px 6px 16px 16px; background: var(--fundo); border-top: 14px solid var(--cafe-com-leite);
  ${CELULAR} { display: contents; }
`;
const Mes = styled.div`
  h3 { margin-bottom: 14px; font-size: 24px; }
  ${CELULAR} {
    padding: 0 10px 10px; border-radius: 6px 6px 16px 16px; background: var(--fundo);
    h3 { margin: 0 -10px 6px; padding: 4px 16px 5px; border-radius: 6px 6px 0 0; background: var(--cafe-com-leite); font-size: 18px; }
  }
`;
const Dias = styled.div`
  display: grid; grid-template-columns: repeat(7, 1fr); gap: 4px; text-align: center; font-size: 15px; font-variant-numeric: tabular-nums;
  ${CELULAR} { gap: 1px 4px; }
`;
const Dia = styled.span`
  position: relative; isolation: isolate; display: grid; place-items: center; aspect-ratio: 1; color: ${(p) => (p.$passou ? 'var(--texto)' : 'var(--titulo)')};
  ${(p) => p.$hoje && 'box-shadow: inset 0 0 0 2px var(--titulo); border-radius: 50%; font-weight: 700;'}
  > i { position: absolute; z-index: -1; inset: 3px; border-radius: 50%; background: ${(p) => p.$cor}; ${comMovimento`transition: transform ${DUR_CSS.slow} ${EASE_CSS.mola};`} }
  ${CELULAR} { width: 32px; justify-self: center; > i { inset: 1px; } }
`;
const Contas = styled.ul`
  margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--linha); font-size: 16px;
  ${CELULAR} { order: 2; margin-top: 0; padding-top: 0; border: 0; }
  li { display: flex; align-items: center; gap: 10px; padding: 5px 0; } b { min-width: 1.6em; font-variant-numeric: tabular-nums; } span { margin-left: auto; }
  i { width: 12px; height: 12px; border-radius: 50%; }
`;

/** Longe do calendário, a lista precisa dizer do que é. */
const TituloDasContas = styled.p`
  display: none; color: var(--titulo); font-weight: 700;
  ${CELULAR} { display: block; order: 1; margin-top: 8px; padding-top: 18px; border-top: 1px solid var(--linha); }
`;

const MAXIMO = 2600;
const IDEIAS = [['Pizza', 90], ['Presente', 250], ['Geladeira', 2400]];
const COR = { ana: 'var(--p-azul-vivo)', beto: 'var(--p-rosa-vivo)', casa: 'var(--linha)', previsto: 'var(--cafe-com-leite)' };
const pessoas = [{ valor: 'ana', pessoa: ANA }, { valor: 'beto', pessoa: BETO }];
const AGENDA = [
  ...CONTAS.filter((c) => c.de === 'casa'), { nome: 'Mercado', dia: 7, de: 'beto' }, { nome: 'Luz', dia: 10, de: 'beto' },
  { nome: 'Assinaturas, ainda vão cair', dia: 28, de: 'previsto' },
].sort((a, b) => a.dia - b.dia);
const fracao = (valor) => `scaleX(${Math.min(1, valor / LIMITE).toFixed(4)})`;
/** Março de 2026 começa em um domingo. */
const DIAS = Array.from({ length: ULTIMO_DIA }, (_, i) => i + 1);

const emPalavras = ({ resta, passou, porDia }) => (passou
  ? `Não cabe: passa ${fmtCurrency(passou)} do limite.`
  : `Cabe. Ainda sobram ${fmtCurrency(resta)}, ou ${fmtCurrency(porDia)} por dia até o dia ${ULTIMO_DIA}.`);

export default function CabeNoMes() {
  const [gasto, setGasto] = useState(0);
  const [quem, setQuem] = useState('ana');
  const [aviso, setAviso] = useState('');
  const conta = cabeNoMes(gasto);
  const ana = PAGOU.ana + (quem === 'ana' ? gasto : 0);
  const juntos = PAGOU.ana + PAGOU.beto + gasto;

  // Só as sugestões são anunciadas: arrastar já fala o valor, e as duas vozes se atropelariam.
  const sugerir = (nome, valor) => {
    const novo = gasto === valor ? 0 : valor;
    setGasto(novo);
    setAviso(novo ? `${nome}: ${emPalavras(cabeNoMes(novo))}` : emPalavras(cabeNoMes(0)));
  };

  return (
    <Secao aria-labelledby="cabe">
      <Largura>
        <Topo data-cena="cover">
          <h2 id="cabe" data-entra="sobe" data-ate="0.26">Cabe no mês?</h2>
          <p data-entra="sobe" data-de="0.1">
            Escolham um gasto e vejam quanto ainda sobra até o dia {ULTIMO_DIA}. No Waltrix, essa conta é feita com o que os dois
            gastaram e com as assinaturas que ainda vão cair.
          </p>
        </Topo>
        <Colunas>
          <Painel data-cena="cover">
            <Resta>
              <p>{conta.passou ? 'Não cabe. Passa do limite em' : 'Ainda cabem'}<b>{fmtCurrency(conta.passou || conta.resta)}</b></p>
              <p>{conta.passou ? 'Dá para esperar abril ou dividir em partes.' : `${fmtCurrency(conta.porDia)} por dia até o dia ${ULTIMO_DIA}`}</p>
            </Resta>
            <div>
              <Barra aria-hidden="true" data-entra="risca" data-de="0.08" data-ate="0.34">
                <i style={{ transform: fracao(juntos + PREVISTO), background: COR.previsto }} />
                <i style={{ transform: fracao(juntos), background: COR.beto }} />
                <i style={{ transform: fracao(ana), background: COR.ana }} />
              </Barra>
              <Legenda>
                <li><i style={{ background: COR.ana }} />{ANA.curto} {fmtCurrency(ana)}</li>
                <li><i style={{ background: COR.beto }} />{BETO.curto} {fmtCurrency(juntos - ana)}</li>
                <li><i style={{ background: COR.previsto }} />Assinaturas {fmtCurrency(PREVISTO)}</li>
                <li>Limite {fmtCurrency(LIMITE)}</li>
              </Legenda>
            </div>
          </Painel>
          <Folhinha>
            <Mes data-cena="cover">
              <h3>Março</h3>
              <Dias aria-hidden="true">
                {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d, i) => <b key={i}>{d}</b>)}
                {DIAS.map((dia) => {
                  const marcado = AGENDA.find((c) => c.dia === dia);
                  const novo = dia === HOJE;
                  return (
                    <Dia key={dia} $passou={dia < HOJE} $hoje={novo} $cor={marcado ? COR[marcado.de] : COR[quem]}>
                      {marcado && <i data-entra="cresce" data-de={0.12 + dia * 0.008} data-ate={0.18 + dia * 0.008} />}
                      {novo && <i style={{ transform: `scale(${gasto ? 0.6 + 0.4 * Math.min(1, gasto / 500) : 0})` }} />}
                      {dia}
                    </Dia>
                  );
                })}
              </Dias>
            </Mes>
            <TituloDasContas>Contas de março</TituloDasContas>
            <Contas>
              {AGENDA.map((c) => <li key={c.nome}><b>{c.dia}</b>{c.nome}<i style={{ background: COR[c.de], marginLeft: 'auto' }} aria-hidden="true" /></li>)}
            </Contas>
          </Folhinha>
          <Painel>
            <Ideias role="group" aria-label="Sugestões de gasto">
              {IDEIAS.map(([nome, valor]) => (
                <Ideia key={nome} type="button" aria-pressed={gasto === valor} onClick={() => sugerir(nome, valor)}>{nome}<i>,</i> <span>{fmtCurrency(valor).replace(',00', '')}</span></Ideia>
              ))}
            </Ideias>
            <Medida>
              <span>Ou arraste o valor <output>{fmtCurrency(gasto)}</output></span>
              <input
                type="range" min="0" max={MAXIMO} step="10" value={gasto} aria-label="Valor do gasto"
                aria-valuetext={`${fmtCurrency(gasto)}. ${emPalavras(conta)}`} onChange={(e) => { setAviso(''); setGasto(Number(e.target.value)); }}
              />
            </Medida>
            <Linha>
              <span aria-hidden="true">Quem paga</span>
              <Segmento
                rotulo="Quem paga" valor={quem} aoMudar={setQuem}
                opcoes={pessoas.map(({ valor, pessoa }) => ({ valor, nome: pessoa.curto, icone: <Avatar pessoa={pessoa} decorativo /> }))}
              />
            </Linha>
            <SoLeitor role="status">{aviso}</SoLeitor>
            <Aviso>Exemplo com nomes e valores inventados.</Aviso>
          </Painel>
        </Colunas>
      </Largura>
    </Secao>
  );
}
