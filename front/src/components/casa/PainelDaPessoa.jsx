// Componente: PainelDaPessoa
// Responsabilidade: as contas e os cartões de uma pessoa, na cor dela. A dona marca o que é dos dois.
// Depende de: components/base, services/espaco, utils/contas

import React, { useState } from 'react';
import styled from 'styled-components';
import { CreditCard, Landmark } from 'lucide-react';
import Avatar from '../base/Avatar';
import { Item, Lista } from '../base/Lista';
import Painel from '../base/Painel';
import { Nota, SoLeitor, TituloSecao } from '../base/Texto';
import { useAviso } from '../../contexts/AvisoContext';
import { marcarConjunta } from '../../services/espaco';
import { formatarMomento } from '../../utils/contas';
import { diaPorExtenso } from '../../utils/lancamentos';
import { diaHoje, fmtCurrency } from '../dashboard/dashboardUtils';

const Nome = styled(TituloSecao)`
  display: flex; align-items: center; gap: var(--e3); margin-bottom: var(--e3); overflow-wrap: anywhere;
  small { font: 400 var(--t-mini) var(--f-texto); color: var(--apagado); }
`;
const Marcar = styled.label`
  display: inline-flex; align-items: center; gap: var(--e2); min-height: 44px; cursor: pointer; font-size: var(--t-mini); color: var(--titulo);
  input { width: 22px; height: 22px; accent-color: var(--acao); }
`;
const Aviso = styled.p`&& { margin: var(--e2) 0 0; font-size: var(--t-mini); font-weight: 700; color: var(--negativo); }`;

const detalheDe = (c) => {
  const tipo = c.tipo === 'cartao' ? 'Cartão' : c.tipo === 'poupanca' ? 'Poupança' : 'Conta';
  const valor = c.tipo === 'cartao'
    ? (c.fatura ? `fatura de ${fmtCurrency(c.fatura.valor)}, vence em ${diaPorExtenso(c.fatura.vencimento, diaHoje())}` : '')
    : fmtCurrency(c.saldo);
  return [`${tipo}${c.numeroFinal ? ` ••${c.numeroFinal}` : ''}`, valor].filter(Boolean).join(', ');
};

/**
 * @param {object} props
 * @param {object} props.pessoa
 * @param {object|null} props.outra - a outra pessoa da casa; sem ela, não há conta conjunta
 * @param {object[]} props.contas   - só as desta pessoa
 * @param {boolean} props.carregando
 * @param {() => void} props.aoMudar - recarregar as contas
 */
export default function PainelDaPessoa({ pessoa, outra, contas, carregando, aoMudar }) {
  const { avisar } = useAviso();
  const [salvando, setSalvando] = useState(null);
  const atualizada = contas.map((c) => c.atualizadaEm).filter(Boolean).sort()[0];

  const marcar = async (conta, conjunta) => {
    setSalvando(conta._id);
    try {
      await marcarConjunta(conta._id, conjunta);
      await aoMudar();
      avisar(conjunta ? 'Marcada como conjunta: os gastos dela contam como da casa.' : 'Os gastos desta conta voltaram a ser só seus.');
    } catch (erro) {
      avisar(erro?.response?.data?.erro || 'Não foi possível mudar a conta. Tente de novo.', { tipo: 'erro' });
    } finally {
      setSalvando(null);
    }
  };

  return (
    <Painel $pessoa={pessoa} aria-label={`Contas de ${pessoa.curto}`}>
      <Nome><Avatar pessoa={pessoa} decorativo />{pessoa.curto}{pessoa.voce && <small>você</small>}</Nome>
      <Lista>
        {contas.map((c) => (
          <Item key={c._id}>
            {c.tipo === 'cartao' ? <CreditCard size={20} strokeWidth={1.7} aria-hidden="true" /> : <Landmark size={20} strokeWidth={1.7} aria-hidden="true" />}
            <div>
              <strong>{c.banco || c.nome}</strong>
              <small>{detalheDe(c)}{c.conjunta && !pessoa.voce && '. Conjunta'}</small>
              {pessoa.voce && outra && (
                <Marcar>
                  <input
                    type="checkbox" checked={Boolean(c.conjunta)} disabled={salvando === c._id}
                    onChange={(e) => marcar(c, e.target.checked)}
                  />
                  <span>
                    {c.tipo === 'cartao' ? 'Cartão conjunto' : 'Conta conjunta'}
                    <SoLeitor>: {c.banco || c.nome}{c.numeroFinal && `, final ${c.numeroFinal}`}</SoLeitor>
                  </span>
                </Marcar>
              )}
              {c.repetida && pessoa.voce && (
                <Aviso>{outra?.curto || 'A outra pessoa'} também conectou esta conta, e os lançamentos entram em dobro. Combinem quem tira a conexão.</Aviso>
              )}
            </div>
          </Item>
        ))}
      </Lista>
      {contas.length === 0 && <p>{carregando ? 'Carregando as contas…' : pessoa.voce ? 'Você ainda não conectou nenhum banco.' : 'Ainda não conectou nenhum banco.'}</p>}
      {atualizada && <Nota style={{ marginTop: 12 }}>Atualizado {formatarMomento(atualizada)}</Nota>}
    </Painel>
  );
}
