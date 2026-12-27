// Componente: AportesPorMes
// Responsabilidade: quanto foi investido em cada mês, lido dos lançamentos e nunca do ativo.
// Depende de: components/base, utils/aportes

import React from 'react';
import styled from 'styled-components';
import { Item, Lista, Secao } from '../base/Lista';
import { Nota, TituloSecao, Valor } from '../base/Texto';
import { sequenciaDeAportes } from '../../utils/aportes';
import { corDe } from '../../utils/pessoas';
import { fmtCurrency, formatarCompetencia } from '../dashboard/dashboardUtils';

const Barra = styled.span`
  display: block; height: 8px; margin-top: 6px; border-radius: 4px; background: var(--trilho); overflow: hidden;
  > span { display: flex; gap: 2px; height: 100%; border-radius: 4px; overflow: hidden; }
`;

const fraseDaSequencia = (serie) => {
  const { meses, saturada, emRisco } = sequenciaDeAportes(serie);
  if (meses < 2) return null;
  return `${meses}${saturada ? ' ou mais' : ''} meses seguidos com aporte.${emRisco ? ' Falta o deste mês.' : ''}`;
};

/**
 * @param {object} props
 * @param {Array<{ competencia: string, aporte: number|null, porPessoa: Record<string, number> }>} props.serie - em ordem
 * @param {object[]} props.pessoas - as que estão à vista
 */
export default function AportesPorMes({ serie, pessoas }) {
  const maior = Math.max(1, ...serie.map((m) => m.aporte || 0));
  const frase = fraseDaSequencia(serie);
  const semAportes = serie.every((m) => m.aporte === 0);
  return (
    <Secao aria-labelledby="aportes">
      <TituloSecao id="aportes">Aportes por mês</TituloSecao>
      <Nota>Vêm dos lançamentos com a categoria Investimentos. Para registrar um, use Lançar.{frase && ` ${frase}`}</Nota>
      {semAportes ? <p style={{ margin: '12px 0 0' }}>Nenhum aporte nos últimos {serie.length} meses.</p> : <Lista>
        {[...serie].reverse().map((m) => (
          <Item key={m.competencia}>
            <div>
              <strong>{formatarCompetencia(m.competencia)}</strong>
              {m.aporte > 0 && (
                <Barra aria-hidden="true">
                  <span style={{ width: `${(m.aporte / maior) * 100}%` }}>
                    {pessoas.filter((p) => m.porPessoa?.[p.id] > 0).map((p) => <i key={p.id} style={{ flex: `${m.porPessoa[p.id]} 0 0`, background: corDe(p, 'forte') }} />)}
                  </span>
                </Barra>
              )}
            </div>
            <div style={{ minWidth: 100 }}>{m.aporte === null ? <small>Não carregou</small> : <Valor>{fmtCurrency(m.aporte)}</Valor>}</div>
          </Item>
        ))}
      </Lista>}
    </Secao>
  );
}
