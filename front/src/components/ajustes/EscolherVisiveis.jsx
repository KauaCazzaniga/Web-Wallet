// Componente: EscolherVisiveis
// Responsabilidade: quais categorias do app aparecem ao lançar. Vale para quem escolhe, neste aparelho; os
//   lançamentos já feitos não mudam.
// Depende de: FinanceContext, components/base

import React from 'react';
import styled from 'styled-components';
import Botao from '../base/Botao';
import Dialogo, { Acoes } from '../base/Dialogo';
import IconeCategoria from '../base/IconeCategoria';
import { Nota } from '../base/Texto';
import { CATS } from '../dashboard/dashboardUtils';
import { GASTOS_FIXOS, GASTOS_FIXOS_PREFIX } from '../../constants/gastosFixos';
import { useFinance } from '../../context/FinanceContext';
import { comMouse } from '../../motion/efeitos';

const Grupo = styled.fieldset`
  display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 0 var(--e4); margin: var(--e4) 0 0; padding: 0; border: 0;
  legend { margin-bottom: var(--e1); padding: 0; font: 500 var(--t-destaque) var(--f-titulo); color: var(--titulo); }
  label { display: flex; align-items: center; gap: var(--e3); min-height: 44px; padding: 4px var(--e2); border-radius: var(--raio-menor); cursor: pointer; }
  ${comMouse`label:hover { background: var(--acao-suave); }`}
  input { flex: none; width: 20px; height: 20px; margin: 0; accent-color: var(--acao); cursor: pointer; }
`;

const alternar = (lista, chave) => (lista.includes(chave) ? lista.filter((c) => c !== chave) : [...lista, chave]);

export default function EscolherVisiveis({ aoFechar }) {
  const { hiddenCatLabels, setHiddenCatLabels, hiddenGfKeys, setHiddenGfKeys } = useFinance();
  const opcao = (chave, nome, icone, ocultas, mudar) => (
    <label key={chave}>
      <input type="checkbox" checked={!ocultas.includes(chave)} onChange={() => mudar(alternar(ocultas, chave))} />
      <IconeCategoria categoria={icone} />{nome}
    </label>
  );
  return (
    <Dialogo titulo="O que aparece ao lançar" aoFechar={aoFechar} largura={620}>
      <Nota>Desmarque as que você não usa. Vale só para você, neste aparelho, e não muda o que já foi lançado.</Nota>
      <Grupo>
        <legend>Do dia a dia</legend>
        {CATS.map((c) => opcao(c, c, c, hiddenCatLabels, setHiddenCatLabels))}
      </Grupo>
      <Grupo>
        <legend>Contas fixas</legend>
        {GASTOS_FIXOS.map(({ key, label }) => opcao(key, label, GASTOS_FIXOS_PREFIX + key, hiddenGfKeys, setHiddenGfKeys))}
      </Grupo>
      <Acoes><Botao $variante="principal" onClick={aoFechar}>Pronto</Botao></Acoes>
    </Dialogo>
  );
}
