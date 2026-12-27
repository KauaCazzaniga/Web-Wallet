// Componente: FormularioCategoria
// Responsabilidade: criar uma categoria da casa ou trocar o nome de uma que a pessoa criou.
// Depende de: FinanceContext, AvisoContext, components/base

import React, { useState } from 'react';
import styled from 'styled-components';
import Botao from '../base/Botao';
import Campo from '../base/Campo';
import Dialogo, { Acoes } from '../base/Dialogo';
import { Erro, Nota } from '../base/Texto';
import { useFinance } from '../../context/FinanceContext';
import { useAviso } from '../../contexts/AvisoContext';
import { comMouse } from '../../motion/efeitos';

const ICONES = [
  ['🏷️', 'Etiqueta'], ['🐾', 'Bicho'], ['🎁', 'Presente'], ['✈️', 'Viagem'], ['👶', 'Bebê'], ['💄', 'Beleza'], ['🏋️', 'Academia'],
  ['📚', 'Livros'], ['🎮', 'Jogos'], ['🎵', 'Música'], ['🎨', 'Arte'], ['☕', 'Café'], ['🍕', 'Pizza'], ['🛒', 'Mercado'],
  ['🌿', 'Plantas'], ['🔧', 'Ferramenta'], ['💻', 'Computador'], ['🚲', 'Bicicleta'], ['🎉', 'Festa'], ['💼', 'Trabalho'],
];

const Icones = styled.fieldset`
  display: grid; grid-template-columns: repeat(auto-fill, minmax(48px, 1fr)); gap: var(--e1); margin: var(--e4) 0 0; padding: 0; border: 0;
  legend { margin-bottom: 6px; padding: 0; font-weight: 700; color: var(--titulo); }
  label { position: relative; display: grid; place-items: center; min-height: 48px; border-radius: var(--raio-menor); font-size: 22px; cursor: pointer; }
  ${comMouse`label:hover { background: var(--trilho); }`}
  label:has(:checked) { background: var(--acao-suave); box-shadow: inset 0 0 0 2px var(--acao); }
  label:has(:focus-visible) { outline: 3px solid var(--acao); outline-offset: 2px; }
  input { position: absolute; inset: 0; margin: 0; opacity: 0; cursor: pointer; }
`;

/** @param {{ categoria: object|null, aoFechar: () => void }} props - `categoria` nula cria uma nova */
export default function FormularioCategoria({ categoria, aoFechar }) {
  const { criarCategoria, renomearCategoria } = useFinance();
  const { avisar } = useAviso();
  const [nome, setNome] = useState(categoria?.label || '');
  const [icone, setIcone] = useState(ICONES[0][0]);
  const [erro, setErro] = useState('');
  const [falha, setFalha] = useState('');
  const [salvando, setSalvando] = useState(false);

  const salvar = async (evento) => {
    evento.preventDefault();
    const novo = nome.trim();
    if (!novo) { setErro('Dê um nome para a categoria.'); return; }
    if (novo === categoria?.label) { aoFechar(); return; }
    setFalha('');
    setSalvando(true);
    try {
      await (categoria ? renomearCategoria(categoria.key, novo) : criarCategoria(novo, icone));
      avisar(categoria ? 'Nome trocado, também nos lançamentos e nos limites.' : `${novo} já aparece ao lançar.`);
      aoFechar();
    } catch (e) {
      setFalha(e?.response?.data?.erro || 'Não foi possível salvar. Confira a internet e tente de novo.');
      setSalvando(false);
    }
  };

  return (
    <Dialogo titulo={categoria ? `Renomear ${categoria.label}` : 'Nova categoria'} aoFechar={aoFechar} bloqueado={salvando} largura={480}>
      <form noValidate onSubmit={salvar}>
        <Campo rotulo="Nome" erro={erro}>
          <input autoFocus maxLength={60} value={nome} onChange={(e) => { setErro(''); setNome(e.target.value); }} />
        </Campo>
        {categoria ? <Nota style={{ marginTop: 12 }}>Os lançamentos e os limites dela acompanham o nome novo.</Nota> : (
          <Icones>
            <legend>Ícone</legend>
            {ICONES.map(([desenho, descricao]) => (
              <label key={desenho}>
                <input type="radio" name="icone" aria-label={descricao} checked={icone === desenho} onChange={() => setIcone(desenho)} />
                <span aria-hidden="true">{desenho}</span>
              </label>
            ))}
          </Icones>
        )}
        {falha && <Erro role="alert">{falha}</Erro>}
        <Acoes>
          <Botao onClick={aoFechar} disabled={salvando}>Cancelar</Botao>
          <Botao type="submit" $variante="principal" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</Botao>
        </Acoes>
      </form>
    </Dialogo>
  );
}
