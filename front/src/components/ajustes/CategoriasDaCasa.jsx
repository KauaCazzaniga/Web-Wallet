// Componente: CategoriasDaCasa
// Responsabilidade: as categorias criadas na casa, com quem criou. Só quem criou renomeia ou remove.
// Depende de: FinanceContext, EspacoContext, AvisoContext, components/ajustes

import React, { useState } from 'react';
import styled from 'styled-components';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import Botao, { BotaoIcone } from '../base/Botao';
import Dialogo, { Acoes } from '../base/Dialogo';
import { Item, Lista } from '../base/Lista';
import Painel from '../base/Painel';
import { Erro, Nota, TituloSecao } from '../base/Texto';
import AvisoFalha from '../ui/AvisoFalha';
import EscolherVisiveis from './EscolherVisiveis';
import FormularioCategoria from './FormularioCategoria';
import { useFinance } from '../../context/FinanceContext';
import { useAviso } from '../../contexts/AvisoContext';
import { useEspaco } from '../../contexts/EspacoContext';
import { corDe } from '../../utils/pessoas';

/** Fundo claro nos dois temas: emoji escuro sumiria no grafite. */
const Ficha = styled.span`
  flex: none; display: grid; place-items: center; width: 40px; height: 40px; border-radius: var(--raio-menor); background: ${(p) => p.$cor}; font-size: 20px; line-height: 1;
`;

export default function CategoriasDaCasa() {
  const { customCats, categoriasFalharam, recarregarCategorias, removerCategoria, hiddenCatLabels, hiddenGfKeys } = useFinance();
  const { eu, temEspaco, pessoaDe } = useEspaco();
  const { avisar } = useAviso();
  const [janela, setJanela] = useState(null); // { tipo: 'form' | 'remover' | 'visiveis', categoria }
  const [removendo, setRemovendo] = useState(false);
  const [falha, setFalha] = useState('');
  const fechar = () => { setJanela(null); setFalha(''); };
  const ocultas = hiddenCatLabels.length + hiddenGfKeys.length;
  const minha = (c) => c.dona === eu?.id;

  const remover = async () => {
    setFalha('');
    setRemovendo(true);
    try {
      await removerCategoria(janela.categoria.key);
      avisar(`${janela.categoria.label} foi removida. Os lançamentos dela estão em Outros.`);
      fechar();
    } catch (e) {
      setFalha(e?.response?.data?.erro || 'Não foi possível remover. Confira a internet e tente de novo.');
    } finally { setRemovendo(false); }
  };

  return (
    <Painel aria-labelledby="categorias">
      <TituloSecao id="categorias">{temEspaco ? 'Categorias da casa' : 'As suas categorias'}</TituloSecao>
      <Nota style={{ marginTop: 6 }}>
        Além das que o app já traz.{temEspaco && ' Os dois usam as mesmas; só quem criou renomeia ou remove.'}
      </Nota>
      {categoriasFalharam && (
        <div style={{ marginTop: 16 }}>
          <AvisoFalha onTentar={recarregarCategorias}>Não foi possível carregar as categorias. Até lá não dá para criar nem mudar.</AvisoFalha>
        </div>
      )}
      {customCats.length > 0 ? (
        <Lista style={{ marginTop: 16 }}>
          {customCats.map((c) => (
            <Item key={c.key}>
              <Ficha aria-hidden="true" $cor={corDe(pessoaDe(c.dona), 'vivo')}>{c.icon}</Ficha>
              <div>
                <strong>{c.label}</strong>
                {temEspaco && c.dona && <small>{minha(c) ? 'Criada por você' : `Criada por ${pessoaDe(c.dona)?.curto || 'outra pessoa'}`}</small>}
              </div>
              {minha(c) && !categoriasFalharam && (
                <div>
                  <BotaoIcone aria-label={`Renomear ${c.label}`} onClick={() => setJanela({ tipo: 'form', categoria: c })}><Pencil size={18} aria-hidden="true" /></BotaoIcone>
                  <BotaoIcone aria-label={`Remover ${c.label}`} onClick={() => setJanela({ tipo: 'remover', categoria: c })}><Trash2 size={18} aria-hidden="true" /></BotaoIcone>
                </div>
              )}
            </Item>
          ))}
        </Lista>
      ) : !categoriasFalharam && <p style={{ margin: '16px 0 0' }}>Nenhuma criada ainda.</p>}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 16 }}>
        <Botao onClick={() => setJanela({ tipo: 'form', categoria: null })} disabled={categoriasFalharam}><Plus size={18} aria-hidden="true" />Nova categoria</Botao>
        <Botao $variante="texto" onClick={() => setJanela({ tipo: 'visiveis' })}>
          Escolher as que aparecem{ocultas > 0 && ` (${ocultas} ${ocultas === 1 ? 'escondida' : 'escondidas'})`}
        </Botao>
      </div>

      {janela?.tipo === 'form' && <FormularioCategoria categoria={janela.categoria} aoFechar={fechar} />}
      {janela?.tipo === 'visiveis' && <EscolherVisiveis aoFechar={fechar} />}
      {janela?.tipo === 'remover' && (
        <Dialogo titulo={`Remover ${janela.categoria.label}?`} aoFechar={fechar} bloqueado={removendo}>
          <p>Os lançamentos dela{temEspaco && ', dos dois,'} passam para Outros e o limite sai. Não dá para desfazer.</p>
          {falha && <Erro role="alert">{falha}</Erro>}
          <Acoes>
            <Botao onClick={fechar} disabled={removendo}>Manter</Botao>
            <Botao $variante="perigo" onClick={remover} disabled={removendo}>{removendo ? 'Removendo…' : 'Remover'}</Botao>
          </Acoes>
        </Dialogo>
      )}
    </Painel>
  );
}
