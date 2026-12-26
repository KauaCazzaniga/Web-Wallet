// Componente: ContasPanel
// Responsabilidade: cartão "Contas": saldo por conta, total disponível e fatura dos
//   cartões (nunca somados), mais o estado da sincronização e o botão "Sincronizar agora".
// Depende de: dashboardStyles (Panel), dashboardUtils (fmtCurrency), utils/contas, motion/tokens

import React from 'react';
import styled, { css, keyframes } from 'styled-components';
import { RefreshCw } from 'lucide-react';
import { Panel } from './dashboardStyles';
import { fmtCurrency } from './dashboardUtils';
import { diaEMes, formatarMomento, rotuloConta, separarContas } from '../../utils/contas';
import { DUR_CSS, EASE_CSS } from '../../motion/tokens';

// ── Styled ────────────────────────────────────────────────────────────────────
const Cabecalho = styled.div`
  display: flex; align-items: center; justify-content: space-between; gap: 0.75rem 1rem;
  flex-wrap: wrap; margin-bottom: 1.25rem;
  h3 { margin: 0; font-size: 0.95rem; font-weight: 700; color: var(--dash-heading); letter-spacing: -0.01em; }
`;

const girar = keyframes`
  from { transform: rotate(0deg); }
  to   { transform: rotate(360deg); }
`;

const BotaoSincronizar = styled.button`
  display: inline-flex; align-items: center; justify-content: center; gap: 0.5rem;
  min-height: 2.75rem; padding: 0 1rem; border-radius: 0.65rem; cursor: pointer;
  font-family: inherit; font-size: 0.82rem; font-weight: 700;
  color: var(--dash-primary); background: var(--dash-primary-soft);
  border: 1px solid var(--dash-border-strong);
  transition: transform ${DUR_CSS.fast} ${EASE_CSS.out};
  &:active:not([aria-disabled='true']) { transform: scale(0.97); }
  &:focus-visible { outline: 2px solid var(--dash-primary); outline-offset: 2px; }
  &[aria-disabled='true'] { cursor: progress; }
  svg { ${p => p.$girando && css`animation: ${girar} 1s linear infinite;`} }
  @media (prefers-reduced-motion: reduce) {
    transition: none;
    svg { animation: none; }
  }
`;

/* Dinheiro disponível e dívida ficam lado a lado, separados por um fio: comparar é útil,
   somar não é. */
const Totais = styled.dl`
  display: grid; grid-template-columns: 1fr 1fr; margin: 0 0 1.25rem;
  > div + div { padding-left: 1.5rem; border-left: 1px solid var(--dash-border); }
  dt { font-size: 0.78rem; color: var(--dash-muted); margin-bottom: 0.3rem; }
  dd {
    margin: 0; font-size: 1.6rem; font-weight: 700; line-height: 1.15; letter-spacing: -0.03em;
    color: var(--dash-heading); font-variant-numeric: tabular-nums;
  }
  @media (max-width: 480px) {
    > div + div { padding-left: 1rem; }
    dd { font-size: 1.15rem; }
  }
`;

const Grupos = styled.div`
  display: grid; gap: 1.25rem 2rem;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr));
`;

const Grupo = styled.section`
  min-width: 0;
  h4 {
    margin: 0; font-size: 0.78rem; font-weight: 600; color: var(--dash-muted-strong);
    padding-bottom: 0.5rem; border-bottom: 1px solid var(--dash-border);
  }
  ul { list-style: none; margin: 0; padding: 0; }
`;

const Linha = styled.li`
  display: flex; align-items: baseline; justify-content: space-between; gap: 1rem;
  padding: 0.7rem 0;
  & + & { border-top: 1px solid var(--dash-border); }
  > div { min-width: 0; }
  strong {
    display: block; font-size: 0.88rem; font-weight: 600; color: var(--dash-heading);
    overflow-wrap: anywhere;
  }
  small { display: block; margin-top: 0.1rem; font-size: 0.75rem; color: var(--dash-muted); }
  > span {
    flex-shrink: 0; font-size: 0.92rem; font-weight: 600; color: var(--dash-heading);
    font-variant-numeric: tabular-nums;
  }
`;

const Aviso = styled.p`
  margin: 0;
  font-size: 0.82rem; line-height: 1.5; color: var(--dash-muted);
  button {
    padding: 0.4rem 0.2rem; border: none; background: none; cursor: pointer; font: inherit;
    font-weight: 600; color: var(--dash-primary); text-decoration: underline;
    &:focus-visible { outline: 2px solid var(--dash-primary); outline-offset: 1px; }
  }
`;

const Rodape = styled.div`
  margin-top: 1rem; padding-top: 0.9rem; border-top: 1px solid var(--dash-border);
  display: grid; gap: 0.45rem;
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.35rem; }
  li { font-size: 0.78rem; line-height: 1.5; color: var(--dash-muted); }
  li strong { font-weight: 600; color: var(--dash-text); }
`;

const Falha = styled.span`
  display: block; color: var(--dash-danger-text);
`;

const Mensagem = styled.p`
  margin: 0;
  font-size: 0.82rem; line-height: 1.5; color: var(--dash-text);
`;

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Situação de uma conexão em texto: cor nunca é a única pista. */
function textoDaConexao(conexao, emCurso) {
  if (emCurso || conexao.status === 'sincronizando') return 'sincronizando…';
  const momento = formatarMomento(conexao.ultimaSincronizacao);
  return momento ? `atualizado ${momento}` : 'ainda não sincronizado';
}

/** Limite usado inclui parcelas futuras: aparece como detalhe, nunca como valor da fatura. */
function detalhesDoCartao({ fatura, saldo, limite }) {
  const temLimite = Number(limite) > 0;
  if (!fatura) return [temLimite ? `Limite de ${fmtCurrency(limite)}` : null];
  return [
    `Vence em ${diaEMes(fatura.vencimento)}`,
    fatura.futuras > 0 ? `Parcelas futuras: ${fmtCurrency(fatura.futuras)}` : null,
    temLimite ? `Limite usado: ${fmtCurrency(saldo)} de ${fmtCurrency(limite)}` : null,
  ];
}

function GrupoDeContas({ id, titulo, contas }) {
  if (contas.length === 0) return null;
  return (
    <Grupo aria-labelledby={id}>
      <h4 id={id}>{titulo}</h4>
      <ul>
        {contas.map((conta) => {
          const detalhe = [
            conta.banco && conta.banco !== conta.nome ? conta.banco : null,
            conta.tipo === 'poupanca' ? 'Poupança' : null,
            ...(conta.tipo === 'cartao' ? detalhesDoCartao(conta) : []),
          ].filter(Boolean).join(' · ');
          return (
            <Linha key={conta._id}>
              <div>
                <strong>{rotuloConta(conta)}</strong>
                {detalhe && <small>{detalhe}</small>}
              </div>
              <span>{fmtCurrency(conta.fatura ? conta.fatura.valor : conta.saldo)}</span>
            </Linha>
          );
        })}
      </ul>
    </Grupo>
  );
}

// ── Componente ────────────────────────────────────────────────────────────────

/**
 * @param {object} sincronizacao - retorno de `useSincronizacaoBancaria`
 */
export default function ContasPanel({ sincronizacao }) {
  const {
    disponivel, configurado, conexoes, contas, totalDisponivel, totalCartoes, totalFaturas,
    carregandoContas, erroContas, sincronizando, conexaoAtual, mensagem,
    sincronizarAgora, recarregarContas,
  } = sincronizacao;

  if (!disponivel) return null;

  const { bancarias, cartoes } = separarContas(contas);
  // Sem a fatura de algum cartão, o número disponível é o limite usado, e o rótulo diz isso.
  const temFaturas = cartoes.length > 0 && cartoes.every((c) => c.fatura);
  const podeSincronizar = configurado && conexoes.length > 0;

  return (
    <Panel as="section" aria-labelledby="contas-titulo">
      <Cabecalho>
        <h3 id="contas-titulo">Contas</h3>
        {podeSincronizar && (
          // aria-disabled em vez de disabled: o foco do teclado não se perde ao clicar.
          <BotaoSincronizar
            type="button"
            $girando={sincronizando}
            aria-disabled={sincronizando}
            onClick={() => { if (!sincronizando) sincronizarAgora(); }}
          >
            <RefreshCw size={15} aria-hidden="true" />
            {sincronizando ? 'Sincronizando…' : 'Sincronizar agora'}
          </BotaoSincronizar>
        )}
      </Cabecalho>

      {!podeSincronizar ? (
        <Aviso>
          Nenhum banco conectado ainda. Quando a conexão for configurada no servidor, suas
          contas aparecem aqui.
        </Aviso>
      ) : (
        <>
          {contas.length > 0 ? (
            <>
              <Totais>
                <div>
                  <dt>Disponível em contas</dt>
                  <dd>{fmtCurrency(totalDisponivel)}</dd>
                </div>
                <div>
                  <dt>{temFaturas ? 'Fatura atual dos cartões' : 'Limite usado nos cartões'}</dt>
                  <dd>{fmtCurrency(temFaturas ? totalFaturas : totalCartoes)}</dd>
                </div>
              </Totais>
              <Grupos>
                <GrupoDeContas id="contas-bancarias" titulo="Saldo por conta" contas={bancarias} />
                <GrupoDeContas id="contas-cartoes" titulo={temFaturas ? 'Fatura por cartão' : 'Limite usado por cartão'} contas={cartoes} />
              </Grupos>
            </>
          ) : !erroContas && (
            <Aviso>
              {carregandoContas
                ? 'Carregando suas contas…'
                : 'Nenhuma conta recebida do banco ainda. Sincronize para buscá-las.'}
            </Aviso>
          )}

          {erroContas && (
            <Aviso>
              Não foi possível atualizar os saldos.{' '}
              <button type="button" onClick={recarregarContas}>Tentar de novo</button>
            </Aviso>
          )}

          <Rodape>
            <ul aria-label="Conexões bancárias">
              {conexoes.map((conexao) => (
                <li key={conexao.id}>
                  <strong>{conexao.nome}</strong>: {textoDaConexao(conexao, conexaoAtual === conexao.id)}
                  {conexao.erro && conexaoAtual !== conexao.id && <Falha>{conexao.erro}</Falha>}
                  {!conexao.erro && conexao.status === 'atencao' && (
                    <Falha>O banco pede atenção. Talvez seja preciso autorizar a conexão de novo.</Falha>
                  )}
                </li>
              ))}
            </ul>
            {/* Sempre no DOM: região criada junto com o texto não é anunciada */}
            <Mensagem role="status">{mensagem}</Mensagem>
          </Rodape>
        </>
      )}
    </Panel>
  );
}
