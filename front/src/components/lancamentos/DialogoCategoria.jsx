// Componente: DialogoCategoria
// Responsabilidade: escolher a categoria de um gasto. Um toque escolhe e fecha: com o toque que abriu,
//   são dois.
// Depende de: components/base, FinanceContext (categorias visíveis), EspacoContext

import React, { useMemo } from 'react';
import styled from 'styled-components';
import Dialogo from '../base/Dialogo';
import IconeCategoria from '../base/IconeCategoria';
import { fmtCurrency, ehCategoriaDeGasto, resolveCatDisplay } from '../dashboard/dashboardUtils';
import { GASTOS_FIXOS_PREFIX } from '../../constants/gastosFixos';
import { useFinance } from '../../context/FinanceContext';
import { useEspaco } from '../../contexts/EspacoContext';
import { comMouse, onda } from '../../motion/efeitos';
import { DUR_CSS, EASE_CSS } from '../../motion/tokens';

const Grade = styled.div`
  display: grid; grid-template-columns: repeat(auto-fill, minmax(156px, 1fr)); gap: var(--e2); margin-top: var(--e3);
`;
const Opcao = styled.button`
  display: flex; align-items: center; gap: var(--e2); min-height: 48px; padding: 6px 14px; border: 0;
  border-radius: var(--raio); background: var(--acao-suave); color: var(--acao); text-align: left; cursor: pointer;
  font: 600 var(--t-mini) / 1.3 var(--f-texto); overflow-wrap: anywhere;
  > :first-child { flex: none; transition: transform ${DUR_CSS.base} ${EASE_CSS.mola}; }
  transition: background ${DUR_CSS.fast}, color ${DUR_CSS.fast}, transform ${DUR_CSS.fast} ${EASE_CSS.out}; -webkit-tap-highlight-color: transparent;
  ${onda()}
  &[aria-pressed='true'] { background: var(--acao); color: var(--acao-texto); }
  ${comMouse`&:hover:not([aria-pressed='true']) { background: var(--destaque); color: var(--destaque-texto); }`}
  @media (prefers-reduced-motion: no-preference) {
    &:active { transform: scale(0.96); }
    @media (hover: hover) { &:hover > :first-child { transform: rotate(-10deg) scale(1.18); } }
  }
`;
const Grupo = styled.h3`margin: var(--e5) 0 0; font: 700 var(--t-mini) var(--f-texto); color: var(--apagado);`;
const Detalhe = styled.p`margin: 0; overflow-wrap: anywhere;`;

/** @param {{ lancamento: object, aoEscolher: (categoria: string) => void, aoFechar: () => void }} props */
export default function DialogoCategoria({ lancamento, aoEscolher, aoFechar }) {
  const { visibleCats, visibleGastosFix } = useFinance();
  const { pessoaDe } = useEspaco();
  const dona = pessoaDe(lancamento.usuario_id);
  const comuns = useMemo(() => {
    const lista = visibleCats.filter((c) => ehCategoriaDeGasto(c) && c !== 'Salário');
    const atual = lancamento.categoria;
    // A atual pode estar oculta ou ser antiga: sem ela, a pessoa não vê onde o lançamento está.
    return lista.includes(atual) || atual.startsWith(GASTOS_FIXOS_PREFIX) ? lista : [atual, ...lista];
  }, [visibleCats, lancamento.categoria]);

  const opcao = (categoria) => (
    <Opcao
      key={categoria} type="button" aria-pressed={categoria === lancamento.categoria}
      onClick={() => (categoria === lancamento.categoria ? aoFechar() : aoEscolher(categoria))}
    >
      <IconeCategoria categoria={categoria} tamanho={18} />{resolveCatDisplay(categoria).label}
    </Opcao>
  );

  return (
    <Dialogo titulo="O que foi isso?" aoFechar={aoFechar} largura={600}>
      <Detalhe>
        {lancamento.descricao}, {fmtCurrency(lancamento.valor)}{dona && `, ${dona.curto}`}.
        {dona && !dona.voce && ` Este lançamento é de ${dona.curto}: aqui você só troca a categoria.`}
      </Detalhe>
      <Grade>{comuns.map(opcao)}</Grade>
      {visibleGastosFix.length > 0 && (
        <>
          <Grupo>Contas fixas</Grupo>
          <Grade>{visibleGastosFix.map(({ key }) => opcao(GASTOS_FIXOS_PREFIX + key))}</Grade>
        </>
      )}
    </Dialogo>
  );
}
