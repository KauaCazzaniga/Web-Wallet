// Componente: LinhaAtivo
// Responsabilidade: um ativo, com a dona à vista. Só ela edita, aporta e exclui (EC-4).
// Depende de: components/base, utils/investimentos

import React from 'react';
import styled from 'styled-components';
import { ArrowUpRight, Pencil, Trash2 } from 'lucide-react';
import Avatar from '../base/Avatar';
import { BotaoIcone } from '../base/Botao';
import { Item } from '../base/Lista';
import { Valor } from '../base/Texto';
import { nomeDoTipo, parteNaCarteira, rendimentoLiquido, totalDoAtivo } from '../../utils/investimentos';
import { fmtCurrency } from '../dashboard/dashboardUtils';

const Linha = styled(Item)`
  flex-wrap: wrap;
  > div.acoes { display: flex; justify-content: flex-end; min-width: ${(p) => p.$acoes * 44}px; }
  @media (max-width: 760px) { > div.acoes { width: 100%; margin: -6px 0 -4px; } > div.acoes:empty { display: none; } }
`;

/**
 * @param {object} props
 * @param {object} props.ativo
 * @param {object} props.pessoa      - a dona
 * @param {boolean} props.comDona    - mostra de quem é: só com duas pessoas
 * @param {number} props.total       - da carteira à vista
 * @param {Function} [props.aoAportar] - ausente com os aportes pausados (RP-12): o botão nem aparece
 */
export default function LinhaAtivo({ ativo, pessoa, comDona, total, aoAportar, aoEditar, aoExcluir }) {
  const parte = parteNaCarteira(ativo, total);
  const liquido = rendimentoLiquido(ativo);
  return (
    <Linha $acoes={aoAportar ? 3 : 2}>
      {comDona && <Avatar pessoa={pessoa} />}
      <div>
        <strong>{ativo.nome}</strong>
        <small>{[nomeDoTipo(ativo.tipo), ativo.taxa, parte !== null && `${parte}% do total`].filter(Boolean).join(', ')}</small>
      </div>
      <div>
        <Valor>{fmtCurrency(totalDoAtivo(ativo))}</Valor>
        {ativo.rendimento > 0 && <small>Rendeu {fmtCurrency(ativo.rendimento)}</small>}
        {liquido && <small>Líquido, {fmtCurrency(liquido)}</small>}
      </div>
      <div className="acoes">
        {pessoa.voce && (
          <>
            {aoAportar && <BotaoIcone aria-label={`Aportar em ${ativo.nome}`} onClick={aoAportar}><ArrowUpRight size={18} aria-hidden="true" /></BotaoIcone>}
            <BotaoIcone aria-label={`Editar ${ativo.nome}`} onClick={aoEditar}><Pencil size={18} aria-hidden="true" /></BotaoIcone>
            <BotaoIcone aria-label={`Excluir ${ativo.nome}`} onClick={aoExcluir}><Trash2 size={18} aria-hidden="true" /></BotaoIcone>
          </>
        )}
      </div>
    </Linha>
  );
}
