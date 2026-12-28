// Componente: Repetidos
// Responsabilidade: perguntar se o gasto que a pessoa lançou e o que o banco trouxe são o mesmo (RP-21). Só a dona responde.
// Depende de: components/base, services/repetidos, EspacoContext, AvisoContext

import { useState } from 'react';
import styled from 'styled-components';
import Avatar from '../base/Avatar';
import Botao from '../base/Botao';
import { Nota, TituloSecao, Valor } from '../base/Texto';
import { fmtCurrency } from '../dashboard/dashboardUtils';
import { useAviso } from '../../contexts/AvisoContext';
import { useEspaco } from '../../contexts/EspacoContext';
import { juntarRepetido, separarRepetido } from '../../services/repetidos';
import { rotuloConta } from '../../utils/contas';
import { diaPorExtenso } from '../../utils/lancamentos';
import { dataCivil } from '../../utils/transaction';

const Caixa = styled.section`
  padding: var(--e4) var(--e5) var(--e2); margin-bottom: var(--e5); border-radius: var(--raio);
  background: var(--superficie); box-shadow: inset 0 0 0 1px var(--linha);
  ul { margin: var(--e3) 0 0; padding: 0; list-style: none; }
`;
const Par = styled.li`
  display: flex; flex-wrap: wrap; align-items: center; gap: var(--e3); padding: var(--e3) 0; border-top: 1px solid var(--linha);
  > div { flex: 1 1 260px; min-width: 0; display: grid; gap: 2px; }
  strong { font: 500 var(--t-corpo) / 1.35 var(--f-titulo); color: var(--titulo); overflow-wrap: anywhere; }
  > [role='group'] { display: flex; flex-wrap: wrap; gap: var(--e2); }
`;

/** @param {{ repetidos: Array<{ nosso: object, doBanco: object }>|null, contas: object[] }} props */
export default function Repetidos({ repetidos, contas }) {
  const { pessoaDe } = useEspaco();
  const { avisar } = useAviso();
  const [salvando, setSalvando] = useState(false);
  if (!repetidos?.length) return null;

  const decidir = async (acao, par, texto) => {
    setSalvando(true);
    try {
      await acao(par);
      avisar(texto);
    } catch (erro) {
      avisar(erro?.response?.data?.erro || 'Não foi possível salvar. Tente de novo.', { tipo: 'erro' });
    }
    setSalvando(false);
  };
  const dia = (l) => diaPorExtenso(dataCivil(l.data_hora));

  return (
    <Caixa aria-labelledby="repetidos">
      <TituloSecao id="repetidos">Parece repetido</TituloSecao>
      <Nota>O mesmo valor foi lançado por vocês e também chegou pelo banco. Enquanto ninguém confirma, os dois contam.</Nota>
      <ul>
        {repetidos.map((par) => {
          const { nosso, doBanco } = par;
          const dona = pessoaDe(nosso.usuario_id);
          const conta = contas.find((c) => String(c._id) === String(doBanco.contaId));
          return (
            <Par key={nosso._id}>
              <Avatar pessoa={dona} />
              <div>
                <strong>{nosso.descricao}, <Valor>{fmtCurrency(nosso.valor)}</Valor></strong>
                <Nota>{nosso.origem === 'pdf' ? 'Importado de PDF' : 'Lançado à mão'}, {dia(nosso)}</Nota>
                <Nota>No banco: {doBanco.descricao}, {dia(doBanco)}{conta ? `, ${rotuloConta(conta)}` : ''}</Nota>
              </div>
              {dona.voce ? (
                <span role="group" aria-label={`${nosso.descricao}: é o mesmo gasto?`}>
                  <Botao $variante="principal" disabled={salvando} onClick={() => decidir(juntarRepetido, par, `${nosso.descricao} agora conta uma vez só.`)}>É o mesmo</Botao>
                  <Botao disabled={salvando} onClick={() => decidir(separarRepetido, par, 'Certo, os dois continuam contando.')}>São dois</Botao>
                </span>
              ) : <Nota>{dona.curto} confirma se é o mesmo.</Nota>}
            </Par>
          );
        })}
      </ul>
    </Caixa>
  );
}
