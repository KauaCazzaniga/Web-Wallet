// Componente: EmQue
// Responsabilidade: o gasto por categoria. No período, com a parte de cada uma no total; com um mês
//   escolhido, com o quanto mudou em relação ao mês anterior.
// Depende de: components/base, utils/pessoas, utils/relatorio (categorias prontas)

import React from 'react';
import styled from 'styled-components';
import IconeCategoria from '../base/IconeCategoria';
import { Item, Lista } from '../base/Lista';
import { SoLeitor, Valor } from '../base/Texto';
import { corDe } from '../../utils/pessoas';
import { fmtCurrency } from '../dashboard/dashboardUtils';
import Mudanca from './Mudanca';

const Ficha = styled.span`
  display: grid; place-items: center; flex: none; width: 34px; height: 34px; border-radius: 11px; background: var(--acao-suave); color: var(--acao);
`;
const Barra = styled.span`
  display: block; height: 8px; margin-top: 6px; border-radius: 4px; background: var(--trilho); overflow: hidden;
  > span { display: flex; gap: 2px; height: 100%; border-radius: 4px; overflow: hidden; }
`;

/**
 * @param {object} props
 * @param {object[]} props.categorias
 * @param {number} props.total
 * @param {object[]} props.pessoas
 * @param {boolean} props.comparando - um mês escolhido, com mês anterior para comparar
 */
export default function EmQue({ categorias, total, pessoas, comparando }) {
  const maior = Math.max(1, ...categorias.map((c) => c.gasto));
  return (
    <Lista>
      {categorias.map((c) => {
        const pagaram = pessoas.filter((p) => c.porPessoa[p.id] > 0);
        return (
          <Item key={c.chave}>
            <Ficha><IconeCategoria categoria={c.chave} tamanho={19} /></Ficha>
            <div>
              <strong>{c.nome}</strong>
              <Barra aria-hidden="true">
                <span style={{ width: `${Math.max(0, (c.gasto / maior) * 100)}%` }}>
                  {pagaram.map((p) => <i key={p.id} style={{ flex: `${c.porPessoa[p.id]} 0 0`, background: corDe(p, 'forte') }} />)}
                </span>
              </Barra>
            </div>
            <div style={{ minWidth: 112 }}>
              <Valor>{fmtCurrency(c.gasto)}</Valor>
              {pagaram.length > 1 && <SoLeitor> ({pagaram.map((p) => `${p.curto} ${fmtCurrency(c.porPessoa[p.id])}`).join(', ')})</SoLeitor>}
              <small>{comparando ? <Mudanca mudanca={c.mudanca} /> : total > 0 && c.gasto > 0 && `${Math.round((c.gasto / total) * 100) || '<1'}% do total`}</small>
            </div>
          </Item>
        );
      })}
    </Lista>
  );
}
