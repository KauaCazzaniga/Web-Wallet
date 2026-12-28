// Componente: JeitoDeCadaUm
// Responsabilidade: cor (ou tom da cor da casa) e formato de quem está usando (EC-11), com o da outra pessoa à vista.
// Depende de: EspacoContext, AvisoContext, components/base

import React from 'react';
import styled from 'styled-components';
import { LayoutGrid, List } from 'lucide-react';
import Avatar from '../base/Avatar';
import { Item, Lista } from '../base/Lista';
import Painel from '../base/Painel';
import Segmento from '../base/Segmento';
import { Nota, TituloSecao } from '../base/Texto';
import { useAviso } from '../../contexts/AvisoContext';
import { useCorDaCasa, useEspaco } from '../../contexts/EspacoContext';
import { corDe } from '../../utils/pessoas';

const Amostra = styled.i`
  width: 18px; height: 18px; border-radius: 50%; background: ${(p) => corDe({ tom: p.$cor }, 'vivo')};
  box-shadow: inset 0 0 0 1px ${(p) => corDe({ tom: p.$cor }, 'forte')};
`;
const Escolhas = styled.div`display: flex; flex-wrap: wrap; gap: var(--e4) var(--e6); margin-top: var(--e4);`;
const Grupo = styled.div`display: grid; gap: 6px; justify-items: start; > span { font-weight: 700; color: var(--titulo); }`;

const AZUL = { valor: 'azul', icone: <Amostra $cor="azul" aria-hidden="true" /> };
const ROSA = { valor: 'rosa', icone: <Amostra $cor="rosa" aria-hidden="true" /> };
const CORES = [{ ...AZUL, nome: 'Azul' }, { ...ROSA, nome: 'Rosa' }];
/** Com uma cor da casa (EC-14), a mesma escolha diz qual dos dois tons dela é de quem. */
const TONS = [{ ...AZUL, nome: 'Tom claro' }, { ...ROSA, nome: 'Tom escuro' }];
const FORMATOS = [
  { valor: 'blocos', nome: 'Blocos', icone: <LayoutGrid size={18} aria-hidden="true" /> },
  { valor: 'linhas', nome: 'Linhas', icone: <List size={18} aria-hidden="true" /> },
];
const nomeDe = (opcoes, valor) => opcoes.find((o) => o.valor === valor)?.nome.toLowerCase();

export default function JeitoDeCadaUm() {
  const { eu, outra, definirJeito } = useEspaco();
  const { corNoSite } = useCorDaCasa();
  const { avisar } = useAviso();
  const cores = corNoSite ? TONS : CORES;
  const rotulo = corNoSite ? 'O seu tom' : 'A sua cor';
  const mudar = (escolha) => definirJeito(escolha)
    .catch(() => avisar('Não foi possível guardar a sua escolha. Tente de novo.', { tipo: 'erro' }));

  return (
    <Painel aria-labelledby="jeito">
      <TituloSecao id="jeito">{outra ? 'O jeito de cada um' : 'O seu jeito'}</TituloSecao>
      <Escolhas>
        <Grupo><span>{rotulo}</span><Segmento rotulo={rotulo} opcoes={cores} valor={eu.cor} aoMudar={(cor) => mudar({ cor })} /></Grupo>
        <Grupo><span>As categorias em</span><Segmento rotulo="Formato das categorias" opcoes={FORMATOS} valor={eu.formato} aoMudar={(formato) => mudar({ formato })} /></Grupo>
      </Escolhas>
      <Nota style={{ marginTop: 12 }}>
        {corNoSite
          ? `O seu tom identifica os seus gastos${outra ? ' para os dois' : ''}. O resto do site segue a cor da casa.`
          : <>A cor muda a aparência do seu app e identifica os seus gastos{outra && ' para os dois. Mudar o seu não muda o do outro'}.</>}
      </Nota>
      {outra && (
        <Lista style={{ marginTop: 16 }}>
          <Item>
            <Avatar pessoa={outra} decorativo />
            <div>
              <strong>{outra.curto}</strong>
              <small>
                Usa {nomeDe(cores, outra.cor)} e {nomeDe(FORMATOS, outra.formato)}
                {outra.cor === eu.cor && (corNoSite
                  ? '. Como o tom é o mesmo, um de vocês aparece no outro'
                  : '. Como a cor é a mesma, uma das duas aparece num tom mais escuro')}
              </small>
            </div>
          </Item>
        </Lista>
      )}
    </Painel>
  );
}
