// Componente: Mudanca
// Responsabilidade: quanto um valor mudou, em palavras: "R$ 40,00 a mais". Sem cor de certo ou errado.
// Depende de: utils/relatorio (`comparar`)

import React from 'react';
import { fmtCurrency } from '../dashboard/dashboardUtils';

/** @param {{ mudanca: { valor: number, percentual: number|null }|null, comPercentual?: boolean }} props */
export default function Mudanca({ mudanca, comPercentual = false }) {
  if (!mudanca) return null;
  const { valor, percentual } = mudanca;
  if (valor === 0) return <>igual</>;
  return (
    <>
      {fmtCurrency(Math.abs(valor))} a {valor > 0 ? 'mais' : 'menos'}
      {comPercentual && percentual !== null && ` (${Math.abs(percentual)}%)`}
    </>
  );
}
