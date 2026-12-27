// Componente: FormularioDeChaves
// Responsabilidade: cadastrar ou trocar as chaves do Meu Pluggy, ou só somar outro banco às que existem. O servidor confere no banco antes de
//   guardar. O segredo sai da memória ao fechar e nunca volta para a tela.
// Depende de: services/espaco, components/base

import React, { useState } from 'react';
import styled from 'styled-components';
import Botao from '../base/Botao';
import Campo from '../base/Campo';
import Dialogo, { Acoes } from '../base/Dialogo';
import { Erro, Nota } from '../base/Texto';
import { adicionarBancos, salvarCredenciais } from '../../services/espaco';

const Formulario = styled.form`display: grid; gap: var(--e4); margin-top: var(--e4);`;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const separar = (texto) => [...new Set(texto.split(/[\s,;]+/).filter(Boolean))];

/** @returns {Record<string, string>} erro por campo. Nenhuma mensagem repete o que foi digitado. */
const conferir = ({ clientId, clientSecret, conexoes }, soBanco) => {
  const erros = {};
  if (!soBanco && !UUID.test(clientId.trim())) erros.clientId = 'O Client ID tem 36 caracteres, com traços. Copie de novo do Meu Pluggy.';
  if (!soBanco && clientSecret.trim().length < 8) erros.clientSecret = 'Cole o Client Secret inteiro.';
  const itens = separar(conexoes);
  if (!itens.length || !itens.every((i) => UUID.test(i))) erros.conexoes = 'Cole o código de cada conexão, um por linha.';
  else if (itens.length > 10) erros.conexoes = 'São até 10 conexões.';
  return erros;
};

const TEXTOS = {
  cadastrar: ['Cadastrar as chaves', 'Tudo está em Acesso à API, no Meu Pluggy. As chaves são guardadas cifradas e não aparecem de novo, nem para você.'],
  trocar: ['Trocar chaves ou bancos', 'Informe de novo as chaves e todas as conexões que devem ficar. As que não estiverem na lista saem do app.'],
  adicionar: ['Adicionar outro banco', 'Autorize o banco no Meu Pluggy e copie o código dele em Acesso à API. As chaves guardadas e os bancos que já estão aqui continuam.'],
};

/** @param {{ modo?: 'cadastrar'|'trocar'|'adicionar', aoSalvar: (situacao: object) => void, aoFechar: () => void }} props */
export default function FormularioDeChaves({ modo = 'cadastrar', aoSalvar, aoFechar }) {
  const soBanco = modo === 'adicionar';
  const [titulo, explicacao] = TEXTOS[modo];
  const [form, setForm] = useState({ clientId: '', clientSecret: '', conexoes: '' });
  const [erros, setErros] = useState({});
  const [falha, setFalha] = useState('');
  const [salvando, setSalvando] = useState(false);
  const campo = (nome) => ({
    value: form[nome], autoComplete: 'off', spellCheck: false, autoCapitalize: 'none',
    onChange: (e) => { setErros({ ...erros, [nome]: undefined }); setForm({ ...form, [nome]: e.target.value }); },
  });

  const salvar = async (evento) => {
    evento.preventDefault();
    const encontrados = conferir(form, soBanco);
    setErros(encontrados);
    setFalha('');
    if (Object.keys(encontrados).length) return;
    setSalvando(true);
    try {
      const itemIds = separar(form.conexoes);
      aoSalvar(await (soBanco ? adicionarBancos(itemIds) : salvarCredenciais({
        clientId: form.clientId.trim(), clientSecret: form.clientSecret.trim(), itemIds,
      })));
    } catch (erro) {
      setFalha(erro?.response?.data?.erro || 'Não foi possível conferir as chaves agora. Tente de novo em alguns minutos.');
      setSalvando(false);
    }
  };

  return (
    <Dialogo titulo={titulo} aoFechar={aoFechar} bloqueado={salvando}>
      <Nota>{explicacao}</Nota>
      <Formulario noValidate autoComplete="off" onSubmit={salvar}>
        {!soBanco && (
          <>
            <Campo rotulo="Client ID" erro={erros.clientId}><input autoFocus type="text" {...campo('clientId')} /></Campo>
            <Campo rotulo="Client Secret" erro={erros.clientSecret}><input type="password" {...campo('clientSecret')} autoComplete="new-password" /></Campo>
          </>
        )}
        <Campo rotulo="Códigos das conexões" dica="Um por linha. Cada banco que você autorizou tem o seu." erro={erros.conexoes}><textarea rows={3} autoFocus={soBanco} {...campo('conexoes')} /></Campo>
        {falha && <Erro role="alert">{falha}</Erro>}
        <Acoes>
          <Botao onClick={aoFechar} disabled={salvando}>Cancelar</Botao>
          <Botao type="submit" $variante="principal" disabled={salvando}>{salvando ? 'Conferindo no banco…' : 'Conferir e conectar'}</Botao>
        </Acoes>
      </Formulario>
    </Dialogo>
  );
}
