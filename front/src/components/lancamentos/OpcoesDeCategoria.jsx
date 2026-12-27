// Componente: OpcoesDeCategoria
// Responsabilidade: as <option> de categoria, iguais em todo formulário: comuns, contas fixas e criadas
//   pela pessoa. Mantém a categoria atual quando ela não está mais entre as opções.
// Depende de: FinanceContext

import React from 'react';
import { useFinance } from '../../context/FinanceContext';
import { GASTOS_FIXOS_PREFIX } from '../../constants/gastosFixos';
import { resolveCatDisplay } from '../dashboard/dashboardUtils';

/** @param {{ atual?: string, lista?: string[] }} props - `lista` troca as comuns (padrão: as visíveis) */
export default function OpcoesDeCategoria({ atual, lista }) {
  const { visibleCats, visibleGastosFix, customCats = [] } = useFinance();
  const criadas = customCats.map(({ label }) => label);
  const comuns = (lista || visibleCats).filter((c) => !criadas.includes(c) && !String(c).startsWith(GASTOS_FIXOS_PREFIX));
  const fixas = visibleGastosFix.map(({ key }) => GASTOS_FIXOS_PREFIX + key);
  const orfa = atual && ![...comuns, ...fixas, ...criadas].includes(atual);
  const opcao = (c) => <option key={c} value={c}>{resolveCatDisplay(c).label}</option>;

  return (
    <>
      {orfa && opcao(atual)}
      {comuns.map(opcao)}
      {fixas.length > 0 && <optgroup label="Contas fixas">{fixas.map(opcao)}</optgroup>}
      {criadas.length > 0 && <optgroup label="Criadas por você">{criadas.map(opcao)}</optgroup>}
    </>
  );
}
