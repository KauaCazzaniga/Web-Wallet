// Componente: campos de entrada
// Responsabilidade: e-mail, senha (com mostrar e ocultar) e código de 6 dígitos, com o que o celular e o
//   gerenciador de senhas precisam para preencher sozinhos.
// Depende de: components/base

import React, { useState } from 'react';
import styled from 'styled-components';
import { Eye, EyeOff } from 'lucide-react';
import { BotaoIcone } from '../base/Botao';
import Campo from '../base/Campo';

/** Links e botões de texto no fim da tela. */
export const Rodape = styled.div`
  display: grid; justify-items: start; gap: var(--e1); padding-top: var(--e3); border-top: 1px solid var(--linha);
  p { padding: var(--e2) 0; }
  a, button { padding-inline: 0; }
`;

const ComBotao = styled.div`
  position: relative;
  input { padding-right: 54px; }
  button { position: absolute; top: 2px; right: 4px; }
`;
const Codigo = styled.input`&& { font: 500 24px / 1.2 var(--f-titulo); letter-spacing: 0.24em; }`;

export function CampoEmail({ valor, aoMudar, ...resto }) {
  return (
    <Campo rotulo="E-mail" dica={resto.dica} erro={resto.erro}>
      <input
        type="email" autoComplete="username" inputMode="email" autoCapitalize="none" required
        autoFocus={resto.autoFocus} value={valor} onChange={(e) => aoMudar(e.target.value)}
      />
    </Campo>
  );
}

/** Recebe do `Campo` o id e a descrição, e os repassa ao controle. */
function EntradaDeSenha({ valor, aoMudar, autoComplete, minLength, ...doCampo }) {
  const [visivel, setVisivel] = useState(false);
  return (
    <ComBotao>
      <input
        {...doCampo} type={visivel ? 'text' : 'password'} autoComplete={autoComplete} minLength={minLength} required
        value={valor} onChange={(e) => aoMudar(e.target.value)}
      />
      <BotaoIcone aria-label={visivel ? 'Ocultar senha' : 'Mostrar senha'} onClick={() => setVisivel((v) => !v)}>
        {visivel ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
      </BotaoIcone>
    </ComBotao>
  );
}

export function CampoSenha({ rotulo = 'Senha', dica, erro, ...entrada }) {
  return <Campo rotulo={rotulo} dica={dica} erro={erro}><EntradaDeSenha {...entrada} /></Campo>;
}

export function CampoCodigo({ valor, aoMudar, dica }) {
  return (
    <Campo rotulo="Código de 6 dígitos" dica={dica}>
      <Codigo
        inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required autoFocus
        value={valor} onChange={(e) => aoMudar(e.target.value.replace(/\D/g, ''))}
      />
    </Campo>
  );
}
