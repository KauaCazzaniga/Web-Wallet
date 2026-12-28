// Componente: Recado
// Responsabilidade: um vencimento no mural, preso pela inicial de quem criou. Os dois marcam como pago; só a dona
//   edita (CV-2 e CV-4).
// Depende de: components/base, utils/vencimentos, utils/pessoas

import React from 'react';
import styled, { css } from 'styled-components';
import { Check, Pencil } from 'lucide-react';
import Avatar from '../base/Avatar';
import Botao, { BotaoIcone } from '../base/Botao';
import { Valor } from '../base/Texto';
import { fmtCurrency } from '../dashboard/dashboardUtils';
import { corDe } from '../../utils/pessoas';
import { descreverAvisos, diasEntre, quandoVence, REPETICOES } from '../../utils/vencimentos';

const Papel = styled.li`
  position: relative; display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 4px 14px; padding: 16px 16px 8px;
  border-radius: var(--raio); background: ${(p) => corDe(p.$pessoa, 'fundo')}; --realce: color-mix(in srgb, var(--superficie) 62%, transparent);
  ${(p) => p.$pago && css`background: var(--superficie); box-shadow: inset 0 0 0 1px var(--linha);`}
  /* O alfinete. */
  > :first-child { position: absolute; top: -12px; right: 16px; box-shadow: 0 0 0 3px var(--fundo); }
`;
/** Uma folha de calendário em miniatura: mês em cima, dia embaixo. */
const Folha = styled.div`
  align-self: start; width: 48px; border-radius: 8px; overflow: hidden; background: var(--superficie); color: var(--titulo); text-align: center;
  box-shadow: inset 0 0 0 1px ${(p) => corDe(p.$pessoa, 'linha')};
  small { display: block; background: ${(p) => corDe(p.$pessoa, 'vivo')}; color: var(--tinta); font: 600 14px / 1.45 var(--f-texto); }
  b { display: block; font: 500 var(--t-h2) / 1.45 var(--f-titulo); font-variant-numeric: tabular-nums; }
`;
const Texto = styled.div`
  strong { display: block; padding-right: 34px; font: 500 var(--t-destaque) / 1.3 var(--f-titulo); color: var(--titulo); overflow-wrap: anywhere; }
  p { margin: 0; color: var(--titulo); font-weight: ${(p) => (p.$perto ? 700 : 400)}; ${(p) => p.$atrasado && 'color: var(--negativo);'} }
  small { display: block; font-size: var(--t-mini); color: var(--texto); }
`;
const Pe = styled.div`
  grid-column: 1 / -1; display: flex; align-items: center; gap: var(--e2); min-height: 44px;
  > :first-child { margin-right: auto; font-size: var(--t-destaque); }
`;

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/**
 * @param {object} props
 * @param {{ dia: string, pago: object|null, vencimento: object }} props.recado
 * @param {object} props.pessoa         - quem criou
 * @param {object|null} props.quemPagou
 * @param {string} props.hoje
 * @param {boolean} props.ocupado       - a mudança está a caminho
 */
export default function Recado({ recado: { dia, pago, vencimento }, pessoa, quemPagou, hoje, ocupado, aoMarcar, aoEditar }) {
  const { titulo, valor, repeticao, avisos } = vencimento;
  const faltam = diasEntre(hoje, dia);
  const repete = REPETICOES.find((r) => r.valor === repeticao)?.curto;
  const detalhes = [repeticao !== 'unica' && repete, descreverAvisos(avisos)].filter(Boolean).join(', ');

  return (
    <Papel $pessoa={pessoa} $pago={Boolean(pago)}>
      <Avatar pessoa={pessoa} />
      <Folha $pessoa={pessoa} aria-hidden="true"><small>{MESES[Number(dia.slice(5, 7)) - 1]}</small><b>{Number(dia.slice(8))}</b></Folha>
      <Texto $perto={!pago && faltam <= 1} $atrasado={!pago && faltam < 0}>
        <strong>{titulo}</strong>
        <p>{pago ? `Pago${quemPagou ? `, ${quemPagou.voce ? 'você marcou' : `${quemPagou.curto} marcou`}` : ''}` : quandoVence(dia, hoje)}</p>
        <small>{detalhes.charAt(0).toUpperCase() + detalhes.slice(1)}</small>
      </Texto>
      <Pe>
        {valor ? <Valor>{fmtCurrency(valor)}</Valor> : <span />}
        {pessoa?.voce && <BotaoIcone aria-label={`Editar ${titulo}`} onClick={aoEditar}><Pencil size={18} aria-hidden="true" /></BotaoIcone>}
        <Botao
          $variante={pago ? 'texto' : 'contorno'} aria-disabled={ocupado} onClick={() => { if (!ocupado) aoMarcar(); }}
          aria-label={pago ? `Desmarcar ${titulo} como pago` : `Marcar ${titulo} como pago`}
        >
          {pago ? 'Desmarcar' : <><Check size={18} aria-hidden="true" />Paguei</>}
        </Botao>
      </Pe>
    </Papel>
  );
}
