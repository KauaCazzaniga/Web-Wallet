// Componente: LinhaAssinatura
// Responsabilidade: uma assinatura, com a dona à vista. Só a dona edita, pausa e exclui (EC-4).
// Depende de: components/base, utils/assinaturas, utils/lancamentos

import React, { createElement } from 'react';
import styled from 'styled-components';
import { Clapperboard, Cloud, Music, Palette, Pause, Pencil, Play, Repeat, Sparkles, Trash2 } from 'lucide-react';
import Avatar from '../base/Avatar';
import { BotaoIcone } from '../base/Botao';
import { Item } from '../base/Lista';
import { Valor } from '../base/Texto';
import { estaAtiva, tipoDoServico } from '../../utils/assinaturas';
import { diaPorExtenso } from '../../utils/lancamentos';
import { dataCivil } from '../../utils/transaction';
import { fmtCurrency } from '../dashboard/dashboardUtils';

const ICONES = { musica: Music, video: Clapperboard, nuvem: Cloud, ia: Sparkles, criacao: Palette, outro: Repeat };

const Linha = styled(Item)`
  flex-wrap: wrap;
  strong { display: flex; align-items: center; gap: var(--e2); }
  strong svg { flex: none; color: var(--acao); }
  > div.acoes { display: flex; width: 132px; }
  @media (max-width: 760px) { > div.acoes { width: 100%; justify-content: flex-end; margin: -6px 0 -4px; } > div.acoes:empty { display: none; } }
`;

const icone = (desenho) => createElement(desenho, { size: 18, 'aria-hidden': true });

/**
 * @param {object} assinatura
 * @param {object} pessoa    - a dona
 * @param {boolean} comDona  - mostra de quem é: só com duas pessoas
 * @param {string} hoje      - "YYYY-MM-DD"
 * @param {boolean} ocupada  - uma mudança desta assinatura está a caminho
 */
export default function LinhaAssinatura({ assinatura, pessoa, comDona, hoje, ocupada, aoEditar, aoAlternar, aoExcluir }) {
  const { nome, valor, categoria, status, billing_cycle: ciclo, next_charge_date: proxima, payment_method: pagamento } = assinatura;
  const ativa = estaAtiva(assinatura);
  const dia = dataCivil(proxima);
  const situacao = ativa ? `Próxima em ${dia ? diaPorExtenso(dia, hoje) : 'dia não informado'}` : status === 'pausado' ? 'Pausada' : 'Cancelada';

  return (
    <Linha>
      {comDona && <Avatar pessoa={pessoa} />}
      <div>
        <strong>{icone(ICONES[tipoDoServico(categoria)])}{nome}</strong>
        <small>{[situacao, pagamento].filter(Boolean).join(', ')}</small>
      </div>
      <div><Valor>{fmtCurrency(valor)}</Valor><small>{ciclo === 'anual' ? 'por ano' : 'por mês'}</small></div>
      <div className="acoes">
        {pessoa.voce && (
          <>
            <BotaoIcone aria-label={`Editar ${nome}`} onClick={aoEditar}>{icone(Pencil)}</BotaoIcone>
            <BotaoIcone aria-label={`${ativa ? 'Pausar' : 'Retomar'} ${nome}`} onClick={aoAlternar} disabled={ocupada}>{icone(ativa ? Pause : Play)}</BotaoIcone>
            <BotaoIcone aria-label={`Excluir ${nome}`} onClick={aoExcluir}>{icone(Trash2)}</BotaoIcone>
          </>
        )}
      </div>
    </Linha>
  );
}
