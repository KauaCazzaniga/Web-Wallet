// Página: Casa (rota /casa, "Nossa casa")
// Responsabilidade: quem está na casa, o que cada um conectou, o convite, a conexão com o banco, a cor da casa
//   e o jeito de cada um.
// Depende de: EspacoContext, hooks/useSincronizacaoBancaria, components/casa

import React from 'react';
import styled from 'styled-components';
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

const Topo = styled.div`padding: 28px 0 var(--e5); > p { max-width: 70ch; margin-top: 6px; text-wrap: pretty; }`;
const Grade = styled.div`
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px;
  > .larga { grid-column: 1 / -1; }
  @media (max-width: 760px) { grid-template-columns: minmax(0, 1fr); }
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
      {carregando ? <p role="status">Carregando a casa…</p> : (
        <Grade>
          {banco.erroContas && <div className="larga"><AvisoFalha onTentar={banco.recarregarContas}>Não foi possível carregar as contas.</AvisoFalha></div>}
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
