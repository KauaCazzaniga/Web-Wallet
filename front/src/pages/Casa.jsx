// Página: Casa (rota /casa, "Nossa casa")
// Responsabilidade: quem está na casa, o que cada um conectou, o convite, a conexão com o banco, a cor da casa
//   e o jeito de cada um.
// Depende de: EspacoContext, hooks/useSincronizacaoBancaria, components/casa

import React from 'react';
import styled, { css } from 'styled-components';
import Casca from '../components/base/Casca';
import { TituloTela } from '../components/base/Texto';
import AvisoFalha from '../components/ui/AvisoFalha';
import ConectarBanco from '../components/casa/ConectarBanco';
import Convite from '../components/casa/Convite';
import CorDaCasa from '../components/casa/CorDaCasa';
import JeitoDeCadaUm from '../components/casa/JeitoDeCadaUm';
import PainelDaPessoa from '../components/casa/PainelDaPessoa';
import SairDaCasa from '../components/casa/SairDaCasa';
import { useEspaco } from '../contexts/EspacoContext';
import { useSincronizacaoBancaria } from '../hooks/useSincronizacaoBancaria';
import { limparExtratos } from '../services/extratos';
import { AMPLO } from '../styles/tokens';

const Topo = styled.div`padding: 28px 0 var(--e5); > p { max-width: 70ch; margin-top: 6px; text-wrap: pretty; }`;
const Grade = styled.div`
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px;
  > .larga { grid-column: 1 / -1; }
  /* As duas pessoas, lado a lado, têm a mesma altura, mesmo que uma tenha menos bancos. */
  ${(p) => p.$dois && css`> :nth-child(-n + 2) { display: grid; }`}
  @media (max-width: 760px) { grid-template-columns: minmax(0, 1fr); }
  /*
   * Na tela grande, as duas pessoas lado a lado, da mesma altura, e uma pilha debaixo de cada uma, para nenhum cartão
   * ficar largo e vazio. A última linha é elástica: é ela que absorve a diferença de altura, sem abrir vão entre cartões.
   */
  @media (min-width: ${AMPLO}) {
    align-items: start;
    > .larga { grid-column: auto; }
    ${(p) => p.$dois && css`
      grid-template-rows: repeat(3, auto) 1fr;
      > :nth-child(-n + 2) { align-self: stretch; }
      > :nth-child(3) { grid-area: 2 / 1; } > :nth-child(4) { grid-area: 2 / 2 / span 2; }
      > :nth-child(5) { grid-area: 3 / 1 / span 2; } > :nth-child(6) { grid-area: 4 / 2; }
    `}
  }
`;

export default function Casa() {
  const { pessoas, outra, temEspaco, podeConvidar, carregando, falhou, recarregar } = useEspaco();
  const banco = useSincronizacaoBancaria({ onSincronizado: limparExtratos });
  const contasDe = (pessoa) => banco.contas.filter((c) => String(c.usuario_id) === pessoa.id);

  return (
    <Casca titulo="Nossa casa">
      <Topo>
        <TituloTela>Nossa casa</TituloTela>
        <p>
          {temEspaco
            ? 'Cada um entra com a própria senha e conecta os próprios bancos. Os dois veem tudo.'
            : 'Por enquanto só você está aqui. Convide quem divide a casa com você, e os dois passam a ver tudo.'}
        </p>
      </Topo>
      {falhou && <AvisoFalha onTentar={recarregar}>Não foi possível carregar quem está na casa.</AvisoFalha>}
      {!carregando && banco.erroContas && (
        <div style={{ marginBottom: 20 }}><AvisoFalha onTentar={banco.recarregarContas}>Não foi possível carregar as contas.</AvisoFalha></div>
      )}
      {carregando ? <p role="status">Carregando a casa…</p> : (
        <Grade $dois={temEspaco}>
          {pessoas.map((p) => (
            <div key={p.id} className={temEspaco ? '' : 'larga'}>
              <PainelDaPessoa
                pessoa={p} outra={p.voce ? outra : null} contas={contasDe(p)}
                carregando={banco.carregandoContas} aoMudar={banco.recarregarContas}
              />
            </div>
          ))}
          {!temEspaco && podeConvidar && <div className="larga"><Convite /></div>}
          <div className="larga"><ConectarBanco banco={banco} temEspaco={temEspaco} /></div>
          <div className="larga"><CorDaCasa /></div>
          <div className="larga"><JeitoDeCadaUm /></div>
          {temEspaco && <div className="larga"><SairDaCasa aoSair={banco.recarregarContas} /></div>}
        </Grade>
      )}
    </Casca>
  );
}
