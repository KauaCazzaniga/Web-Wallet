// Componente: LinhaLancamento
// Responsabilidade: um lançamento: de quem é, o quê, de qual conta, a categoria (botão que troca) e o
//   valor. As ações da dona ficam em `acoes`.
// Depende de: components/base, utils/lancamentos, utils/contas, motion/efeitos

import { useState } from 'react';
import styled, { css } from 'styled-components';
import Avatar from '../base/Avatar';
import IconeCategoria from '../base/IconeCategoria';
import { Valor } from '../base/Texto';
import { resolveCatDisplay } from '../dashboard/dashboardUtils';
import { ehDespesa, ehEstorno } from '../../utils/movimentos';
import { notaDoTipo, valorComSinal } from '../../utils/lancamentos';
import { rotuloConta } from '../../utils/contas';
import { comMouse, linhaViva, onda, pousar } from '../../motion/efeitos';
import { DUR_CSS, EASE_CSS } from '../../motion/tokens';

const Linha = styled.li`
  ${linhaViva()}
  display: grid; align-items: center; gap: 2px var(--e3); padding: 11px 0; border-top: 1px solid var(--linha);
  grid-template-columns: 32px minmax(0, 1fr) auto auto ${(p) => (p.$comAcoes ? '88px' : '')};
  grid-template-areas: 'quem oque categoria valor${(p) => (p.$comAcoes ? ' acoes' : '')}';
  @media (max-width: 760px) {
    grid-template-columns: 32px minmax(0, 1fr) auto; grid-template-areas: 'quem oque valor' '. categoria acoes';
  }
  /* Com espaço, vira tabela: a conta ganha coluna, e a categoria fica perto do nome. */
  @container (min-width: 1000px) {
    grid-template-columns: 32px minmax(0, 1.5fr) minmax(0, 1fr) 230px 130px ${(p) => (p.$comAcoes ? '88px' : '')};
    grid-template-areas: 'quem oque conta categoria valor${(p) => (p.$comAcoes ? ' acoes' : '')}'; column-gap: var(--e5);
  }
  > :first-child { grid-area: quem; }
`;
const OQue = styled.div`
  grid-area: oque; min-width: 0;
  @container (min-width: 1000px) { display: contents; strong { grid-area: oque; } && small { grid-area: conta; color: var(--texto); } }
  strong { display: block; font: 500 var(--t-corpo) / 1.35 var(--f-titulo); color: var(--titulo); overflow-wrap: anywhere; }
  small { display: block; font-size: var(--t-mini); color: var(--apagado); }
`;
const Categoria = styled.div`
  grid-area: categoria; justify-self: end;
  @media (max-width: 760px) { justify-self: start; }
  @container (min-width: 1000px) { justify-self: start; }
`;
const Etiqueta = styled.button`
  display: inline-flex; align-items: center; gap: var(--e2); min-height: 44px; padding: 6px 14px; border: 0;
  border-radius: var(--raio); background: var(--acao-suave); color: var(--acao); text-align: left; cursor: pointer;
  font: 600 var(--t-mini) / 1.3 var(--f-texto);
  box-shadow: inset 0 0 0 1px transparent; -webkit-tap-highlight-color: transparent;
  transition: background ${DUR_CSS.fast}, box-shadow ${DUR_CSS.fast}, transform ${DUR_CSS.fast} ${EASE_CSS.out};
  ${onda()}
  svg { flex: none; transition: transform ${DUR_CSS.base} ${EASE_CSS.mola}; }
  /* Linha acesa: a etiqueta mostra que é um botão. */
  @media (hover: hover) { ${Linha}:hover & { background: var(--superficie); box-shadow: inset 0 0 0 1px var(--acao); } }
  ${comMouse`${Linha}:hover &:hover { background: var(--mistura); color: var(--tinta); box-shadow: none; }`}
  @media (prefers-reduced-motion: no-preference) {
    &:active { transform: scale(0.95); }
    @media (hover: hover) { &:hover svg { transform: rotate(-10deg) scale(1.15); } }
    ${(p) => p.$trocada && css`animation: ${pousar} ${DUR_CSS.slow} ${EASE_CSS.out};`}
  }
`;
const Nota = styled.span`font-size: var(--t-mini); color: var(--apagado);`;
const Quanto = styled(Valor)`grid-area: valor; text-align: right; min-width: 104px; @media (max-width: 760px) { min-width: 0; }`;
const Botoes = styled.div`grid-area: acoes; display: flex; justify-self: end;`;

/**
 * @param {object} props
 * @param {object} props.lancamento
 * @param {object} props.pessoa   - dona do lançamento
 * @param {object} [props.conta]
 * @param {(lancamento: object) => void} props.aoTrocarCategoria
 * @param {React.ReactNode} [props.acoes] - `false`: esta linha não tem, mas a lista sim (mantém a coluna)
 */
export default function LinhaLancamento({ lancamento, pessoa, conta, aoTrocarCategoria, acoes }) {
  const { descricao, categoria, parcela, situacao } = lancamento;
  const nota = notaDoTipo(lancamento);
  // A etiqueta só comemora quando a categoria muda com a linha na tela, não ao abrir.
  const [aoAbrir] = useState(categoria);
  const nome = resolveCatDisplay(categoria).label;
  const detalhes = [
    ehEstorno(lancamento) && 'Devolução',
    conta ? rotuloConta(conta) : lancamento.origem === 'pdf' ? 'Importado de PDF' : lancamento.origem === 'manual' ? 'Lançado à mão' : '',
    parcela && `parcela ${parcela.numero} de ${parcela.total}`,
    situacao === 'pendente' && 'pendente',
  ].filter(Boolean).join(', ');

  return (
    <Linha $comAcoes={acoes !== undefined}>
      <Avatar pessoa={pessoa} />
      <OQue><strong>{descricao}</strong>{detalhes && <small>{detalhes}</small>}</OQue>
      <Categoria>
        {ehDespesa(lancamento) ? (
          <Etiqueta $trocada={categoria !== aoAbrir} type="button" onClick={() => aoTrocarCategoria(lancamento)} aria-label={`${descricao}: ${nome}. Trocar categoria`}>
            <IconeCategoria categoria={categoria} tamanho={17} />
            {categoria === 'Outros' ? 'Definir categoria' : nome}
          </Etiqueta>
        ) : null}
        {nota && <Nota>{nota}</Nota>}
      </Categoria>
      <Quanto>{valorComSinal(lancamento)}</Quanto>
      {acoes && <Botoes>{acoes}</Botoes>}
    </Linha>
  );
}
