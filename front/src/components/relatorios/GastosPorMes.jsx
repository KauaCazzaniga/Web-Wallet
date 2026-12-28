// Componente: GastosPorMes
// Responsabilidade: o gasto de cada mês em uma coluna, dividida entre a casa e cada pessoa. No celular as
//   colunas viram linhas, com o valor ao lado. Escolher um mês faz a tela inteira falar dele.
// Depende de: utils/relatorio (marcas e valor curto), utils/pessoas, motion

import styled, { keyframes } from 'styled-components';
import { DUR_CSS, EASE_CSS } from '../../motion/tokens';
import { rotularCompetencia } from '../../utils/aportes';
import { listarNomesDeMeses, marcasDoEixo, valorCurto } from '../../utils/relatorio';
import { fmtCurrency } from '../dashboard/dashboardUtils';

const subir = keyframes`from { transform: scaleY(0); }`;
const alongar = keyframes`from { transform: scaleX(0); }`;

const Quadro = styled.div`
  position: relative; --rodape: 52px; height: 290px; padding: 22px 0 var(--rodape) 74px;
  @media (max-width: 760px) { height: auto; padding: 0; }
`;
const Marca = styled.div`
  position: absolute; left: 0; right: 0; bottom: calc(var(--rodape) + (100% - var(--rodape) - 22px) * ${(p) => p.$altura});
  display: flex; align-items: center; height: 0; font-size: var(--t-mini); color: var(--apagado); white-space: nowrap;
  span { width: 66px; text-align: right; }
  &::after { content: ''; flex: 1; margin-left: 8px; height: 1px; background: ${(p) => (p.$altura ? 'var(--linha)' : 'var(--contorno)')}; }
  @media (max-width: 760px) { display: none; }
`;
const Meses = styled.ul`
  position: relative; display: flex; height: 100%; margin: 0; padding: 0; list-style: none;
  li { flex: 1; min-width: 0; height: 100%; }
  @media (max-width: 760px) { display: grid; height: auto; li { height: auto; } }
`;
const Coluna = styled.button`
  position: relative; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; width: 100%; height: 100%;
  padding: 0; border: 0; border-radius: var(--raio-menor) var(--raio-menor) 0 0; background: none; color: var(--texto); font: inherit; cursor: pointer;
  -webkit-tap-highlight-color: transparent; transition: background ${DUR_CSS.fast};
  &[aria-pressed='true'] { background: var(--acao-suave); color: var(--titulo); }
  @media (hover: hover) { &:hover:not([aria-pressed='true']) { background: var(--trilho); } &:hover .valor { opacity: 1; } }
  &:focus-visible .valor, &[aria-pressed='true'] .valor { opacity: 1; }
  .valor {
    margin-bottom: 4px; font: 500 var(--t-mini) / 1.2 var(--f-titulo); color: var(--titulo); white-space: nowrap; opacity: 0;
    transition: opacity ${DUR_CSS.fast};
  }
  @media (max-width: 760px) {
    display: grid; grid-template-columns: 58px minmax(0, 1fr) auto; gap: 10px; align-items: center; height: auto; min-height: 44px; padding: 0 8px;
    border-radius: var(--raio-menor); text-align: left;
    .valor { order: 3; margin: 0; opacity: 1; }
  }
`;
const Rotulo = styled.span`
  position: absolute; top: 100%; left: -8px; right: -8px; padding-top: 8px; font-size: var(--t-mini); line-height: 1.3; text-align: center;
  font-weight: ${(p) => (p.$ativo ? 700 : 400)};
  /* O mês em curso leva um ponto: ainda vai mudar. */
  ${(p) => p.$emCurso && `&::before { content: ''; display: inline-block; width: 9px; height: 9px; margin-right: 5px; border-radius: 50%;
    background: var(--acao); }`}
  @media (min-width: 761px) { .ano { display: none; } }
  @media (max-width: 760px) { position: static; order: 1; padding: 0; text-align: left; white-space: nowrap; }
`;
const Pilha = styled.span`
  /* Sem encolher: o valor em cima ocupa espaço, e a coluna mais alta ficava do tamanho das outras. */
  flex-shrink: 0; display: flex; flex-direction: column-reverse; gap: 2px; width: min(44px, 62%); height: calc(var(--parte) * 1%); min-height: ${(p) => (p.$vazia ? 0 : '3px')};
  border-radius: 5px 5px 0 0; overflow: hidden; transform-origin: bottom; animation: ${subir} ${DUR_CSS.slow} ${EASE_CSS.out};
  i { min-height: 0; min-width: 0; }
  @media (max-width: 760px) {
    order: 2; flex-direction: row; width: calc(var(--parte) * 1%); min-width: ${(p) => (p.$vazia ? 0 : '3px')}; height: 16px; min-height: 0;
    border-radius: 0 5px 5px 0; transform-origin: left; animation-name: ${alongar};
  }
  @media (prefers-reduced-motion: reduce) { animation: none; }
`;
const SemDados = styled.span`
  margin-bottom: 8px; font-size: var(--t-mini); line-height: 1.3; color: var(--apagado); text-align: center;
  @media (max-width: 760px) { order: 2; grid-column: 2 / -1; margin: 0; text-align: left; }
`;

/**
 * @param {object} props
 * @param {object[]} props.linhas - de `montarRelatorio`
 * @param {Array<{ nome: string, estilo: object, valorDe: (linha: object) => number }>} props.partes - de baixo para cima
 * @param {string|null} props.foco - mês escolhido
 * @param {(mes: string|null) => void} props.aoFocar
 */
export default function GastosPorMes({ linhas, partes, foco, aoFocar }) {
  const marcas = marcasDoEixo(Math.max(0, ...linhas.map((l) => l.gasto || 0)));
  const topo = marcas[marcas.length - 1];
  return (
    <Quadro>
      <div aria-hidden="true">
        {marcas.map((m) => <Marca key={m} $altura={m / topo}><span>{valorCurto(m)}</span></Marca>)}
      </div>
      <Meses aria-label="Gastos por mês">
        {linhas.map((l, i) => {
          // Com muitas colunas, o ano só aparece onde ele muda; na lista do celular, sempre.
          const [nomeDoMes, ano] = rotularCompetencia(l.mes).split(' ');
          const rotulo = (
            <Rotulo $ativo={foco === l.mes} $emCurso={l.emCurso}>
              {nomeDoMes} <span className={linhas.length > 6 && i > 0 && !l.mes.endsWith('-01') ? 'ano' : undefined}>{ano}</span>
            </Rotulo>
          );
          if (l.semDados) {
            return <li key={l.mes}><Coluna as="div" style={{ cursor: 'default' }}><SemDados>Não carregou</SemDados>{rotulo}</Coluna></li>;
          }
          const valores = partes.map((p) => ({ ...p, valor: Math.max(0, p.valorDe(l)) }));
          const detalhe = partes.length > 1 ? `. ${partes.map((p) => `${p.nome}, ${fmtCurrency(p.valorDe(l))}`).join('. ')}` : '';
          return (
            <li key={l.mes}>
              <Coluna
                type="button" aria-pressed={foco === l.mes} onClick={() => aoFocar(foco === l.mes ? null : l.mes)}
                aria-label={`${listarNomesDeMeses([l.mes])}${l.emCurso ? ', em curso' : ''}: ${fmtCurrency(l.gasto)}${detalhe}`}
              >
                <span className="valor">{valorCurto(l.gasto)}</span>
                <Pilha $vazia={!(l.gasto > 0)} style={{ '--parte': Math.max(0, Math.min(100, (l.gasto / topo) * 100)) }}>
                  {valores.filter((v) => v.valor > 0).map((v) => <i key={v.nome} style={{ flex: `${v.valor} 0 0`, ...v.estilo }} />)}
                </Pilha>
                {rotulo}
              </Coluna>
            </li>
          );
        })}
      </Meses>
    </Quadro>
  );
}
