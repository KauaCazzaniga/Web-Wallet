// Componente: RevisarExtrato
// Responsabilidade: conferir o que foi lido do PDF antes de gravar: o que entra, tipo, categoria e
//   destino de cada aporte.
// Depende de: components/base, LinhaDoExtrato, services/importacao (semDestino)

import React, { useState } from 'react';
import styled from 'styled-components';
import { TriangleAlert } from 'lucide-react';
import Botao from '../base/Botao';
import Dialogo from '../base/Dialogo';
import LinhaDoExtrato from './LinhaDoExtrato';
import { semDestino } from '../../services/importacao';
import { diaPorExtenso } from '../../utils/lancamentos';
import { diaHoje } from '../dashboard/dashboardUtils';

const Aviso = styled.p`
  display: flex; gap: var(--e3); margin: var(--e4) 0 0; padding: var(--e3) var(--e4); border-radius: var(--raio-menor);
  background: var(--trilho); color: var(--texto); font-size: var(--t-mini);
  svg { flex: none; margin-top: 2px; }
`;
const Lista = styled.ul`margin: var(--e4) 0 0; padding: 0; list-style: none;`;
const Rodape = styled.div`
  position: sticky; bottom: calc(-1 * var(--e5)); display: flex; align-items: center; justify-content: space-between;
  flex-wrap: wrap; gap: var(--e3); margin: 0 0 calc(-1 * var(--e5)); padding: var(--e4) 0 var(--e5);
  background: var(--superficie); border-top: 1px solid var(--linha);
  div { display: flex; gap: var(--e3); }
  @media (max-width: 760px) { div, button { flex: 1; } }
`;

const periodoEscrito = ({ inicio, fim } = {}) =>
  (inicio && fim ? `, de ${diaPorExtenso(inicio, diaHoje())} a ${diaPorExtenso(fim, diaHoje())}` : '');

/**
 * @param {object} extrato - de `services/importacao.lerExtrato`
 * @param {(idLocal: string, mudanca: object) => void} aoMudarLinha
 * @param {(destinos: Record<string, object>) => void} aoConfirmar
 */
export default function RevisarExtrato({ extrato, salvando = false, temConexaoBancaria = false, aoMudarLinha, aoConfirmar, aoFechar }) {
  const [destinos, setDestinos] = useState({});
  const { transacoes, banco, periodo, observacoes } = extrato;
  const marcadas = transacoes.filter((t) => t.incluir).length;
  const definirDestino = (idLocal, destino) => setDestinos((atuais) => ({ ...atuais, [idLocal]: destino }));
  const mudarLinha = (idLocal, mudanca) => {
    // O seletor recomeça vazio ao trocar a categoria: o destino anterior não vale mais.
    if (mudanca.categoria) definirDestino(idLocal, null);
    aoMudarLinha(idLocal, mudanca);
  };
  const faltaDestino = semDestino(transacoes, destinos).length > 0;

  return (
    <Dialogo titulo="Conferir o extrato" aoFechar={aoFechar} bloqueado={salvando} largura={920}>
      <p style={{ margin: 0 }}>
        {transacoes.length === 1 ? '1 lançamento lido' : `${transacoes.length} lançamentos lidos`}
        {banco ? ` do ${banco}` : ''}{/^\d{4}-\d{2}-\d{2}$/.test(periodo?.inicio || '') ? periodoEscrito(periodo) : ''}.
        {' '}Desmarque o que não quiser importar. Os que parecem repetidos já vêm desmarcados.
      </p>
      {observacoes && <Aviso>{observacoes}</Aviso>}
      {temConexaoBancaria && (
        <Aviso role="note">
          <TriangleAlert size={18} aria-hidden="true" />
          <span>Há um banco conectado. Se este extrato for dele, alguns lançamentos podem entrar duas vezes. Confira antes de importar.</span>
        </Aviso>
      )}
      <Lista>
        {transacoes.map((t) => (
          <LinhaDoExtrato
            key={t.idLocal} transacao={t} aoMudar={(mudanca) => mudarLinha(t.idLocal, mudanca)}
            aoEscolherDestino={(destino) => definirDestino(t.idLocal, destino)}
          />
        ))}
      </Lista>
      <Rodape>
        <span role="status">
          {faltaDestino ? 'Escolha o destino de cada investimento marcado.' : `${marcadas} de ${transacoes.length} marcados`}
        </span>
        <div>
          <Botao onClick={aoFechar} disabled={salvando}>Cancelar</Botao>
          <Botao $variante="principal" onClick={() => aoConfirmar(destinos)} disabled={salvando || !marcadas || faltaDestino}>
            {salvando ? 'Importando…' : `Importar ${marcadas}`}
          </Botao>
        </div>
      </Rodape>
    </Dialogo>
  );
}
