// Componente: SaldosEFaturas
// Responsabilidade: o que há nas contas e as faturas a pagar, sempre separados. Mostra quando os dados
//   foram atualizados, o botão de atualizar e o banco que falhou.
// Depende de: hooks/useSincronizacaoBancaria (retorno), utils/contas, EspacoContext, components/base

import React from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { RefreshCw } from 'lucide-react';
import Avatar from '../base/Avatar';
import Botao from '../base/Botao';
import { Caminho, Item, Lista, Secao, Total } from '../base/Lista';
import { Nota, TituloSecao, Valor } from '../base/Texto';
import AvisoFalha from '../ui/AvisoFalha';
import { useEspaco } from '../../contexts/EspacoContext';
import { formatarMomento, resumirContas } from '../../utils/contas';
import { diaPorExtenso } from '../../utils/lancamentos';
import { diaHoje, fmtCurrency } from '../dashboard/dashboardUtils';

const Rodape = styled.div`
  display: grid; gap: var(--e2); justify-items: start; margin-top: var(--e3);
  ul { margin: 0; padding-left: 18px; font-size: var(--t-mini); }
`;

const PROBLEMA = 'O banco pede atenção. Talvez seja preciso autorizar a conexão de novo.';
const nomeDaConta = (c) => [c.tipo === 'cartao' ? 'Cartão' : c.tipo === 'poupanca' ? 'Poupança' : 'Conta', c.numeroFinal && `••${c.numeroFinal}`]
  .filter(Boolean).join(' ');

/** O que dizer do cartão: a fatura atual ou, sem ela, o limite usado, que não é a fatura (RP-18). */
const Cartao = ({ cartao }) => {
  const { fatura, saldo } = cartao;
  if (!fatura) return <><Valor>{fmtCurrency(saldo)}</Valor><small>limite usado</small></>;
  return <><Valor>{fmtCurrency(fatura.valor)}</Valor>{fatura.futuras > 0 && <small>+ {fmtCurrency(fatura.futuras)} depois</small>}</>;
};

/**
 * @param {object} props
 * @param {object} props.banco - retorno de `useSincronizacaoBancaria`
 * @param {(conta: object) => boolean} props.ehDe - filtro por pessoa
 */
export default function SaldosEFaturas({ banco, ehDe }) {
  const { pessoaDe } = useEspaco();
  const { contas, carregandoContas, erroContas, recarregarContas, conexoes, sincronizando, mensagem, sincronizarAgora } = banco;
  const { bancarias, cartoes, disponivel, faturas, temRepetida } = resumirContas(contas, ehDe);
  const comProblema = conexoes.filter((c) => c.erro || c.status === 'atencao');
  // A mais antiga: "atualizado hoje" não pode esconder um banco parado há dias.
  const momento = conexoes.map((c) => c.ultimaSincronizacao).filter(Boolean).sort()[0];

  return (
    <>
      <Secao aria-labelledby="nas-contas">
        <TituloSecao id="nas-contas">Nas contas</TituloSecao>
        {contas.length > 0 && (
          <>
            <Total>{fmtCurrency(disponivel)}</Total>
            <Lista>
              {bancarias.map((c) => (
                <Item key={c._id}>
                  <Avatar pessoa={pessoaDe(c.usuario_id)} />
                  <div><strong>{c.banco || c.nome}</strong><small>{nomeDaConta(c)}{c.conjunta && ', conjunta'}</small></div>
                  <div><Valor>{fmtCurrency(c.saldo)}</Valor></div>
                </Item>
              ))}
            </Lista>
          </>
        )}
        {contas.length === 0 && !erroContas && (
          <Nota>
            {carregandoContas ? 'Carregando as contas…' : 'Nenhum banco conectado ainda. Com um banco conectado, o saldo e os gastos chegam sozinhos.'}
          </Nota>
        )}
        {erroContas && <AvisoFalha onTentar={recarregarContas}>Não foi possível atualizar os saldos.</AvisoFalha>}
        {temRepetida && <Nota>Uma conta foi conectada pelos dois e aparece uma vez só. Os lançamentos dela entram em dobro: <Link to="/casa">resolver em Nossa casa</Link>.</Nota>}

        <Rodape>
          {contas.length === 0 && !carregandoContas && !erroContas && <Botao as={Link} to="/casa">Conectar um banco</Botao>}
          {comProblema.length > 0 && !sincronizando && (
            <ul>{comProblema.map((c) => <li key={c.id}>{c.nome}: {c.erro || PROBLEMA}</li>)}</ul>
          )}
          {comProblema.length > 0 && !sincronizando && <Caminho to="/casa">Ver a conexão em Nossa casa</Caminho>}
          {conexoes.length > 0 && (
            <>
              {momento && <Nota>Atualizado {formatarMomento(momento)}</Nota>}
              {/* aria-disabled em vez de disabled: o foco do teclado não se perde ao clicar. */}
              <Botao aria-disabled={sincronizando} onClick={() => { if (!sincronizando) sincronizarAgora(); }}>
                <RefreshCw size={18} aria-hidden="true" />{sincronizando ? 'Buscando no banco…' : 'Atualizar'}
              </Botao>
            </>
          )}
          {/* Sempre no DOM: região criada junto com o texto não é anunciada. */}
          <Nota as="div" role="status">{sincronizando ? 'Buscando no banco. Pode levar um minuto, e você pode continuar usando o app.' : mensagem}</Nota>
        </Rodape>
      </Secao>

      {cartoes.length > 0 && (
        <Secao aria-labelledby="faturas">
          <TituloSecao id="faturas">Faturas a pagar</TituloSecao>
          <Nota>Não estão descontadas das contas.</Nota>
          {faturas > 0 && cartoes.length > 1 && <Total>{fmtCurrency(faturas)}</Total>}
          <Lista>
            {cartoes.map((c) => (
              <Item key={c._id}>
                <Avatar pessoa={pessoaDe(c.usuario_id)} />
                <div>
                  <strong>{c.banco || c.nome}</strong>
                  <small>{nomeDaConta(c)}{c.fatura && `, vence em ${diaPorExtenso(c.fatura.vencimento, diaHoje())}`}</small>
                </div>
                <div><Cartao cartao={c} /></div>
              </Item>
            ))}
          </Lista>
        </Secao>
      )}
    </>
  );
}
