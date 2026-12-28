// Componente: ConectarBanco
// Responsabilidade: conectar os próprios bancos pelo Meu Pluggy: passo a passo, cadastro das chaves,
//   teste e remoção. O segredo só existe no formulário aberto: nenhuma resposta o traz de volta.
// Depende de: services/espaco, components/base

import { useCallback, useEffect, useState } from 'react';
import styled from 'styled-components';
import { Link2, Plus } from 'lucide-react';
import Botao from '../base/Botao';
import Dialogo, { Acoes } from '../base/Dialogo';
import Painel from '../base/Painel';
import { Nota, TituloSecao } from '../base/Texto';
import AvisoFalha from '../ui/AvisoFalha';
import FormularioDeChaves from './FormularioDeChaves';
import { useAviso } from '../../contexts/AvisoContext';
import { useEspaco } from '../../contexts/EspacoContext';
import { obterCredenciais, removerCredenciais, testarCredenciais } from '../../services/espaco';

const Passos = styled.ol`
  display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--e5); margin: var(--e4) 0 var(--e5); padding: 0; list-style: none;
  strong { display: block; margin-bottom: 2px; font: 500 var(--t-corpo) / 1.4 var(--f-titulo); color: var(--titulo); }
  @media (max-width: 760px) { grid-template-columns: 1fr; gap: var(--e4); }
`;
const Botoes = styled.div`display: flex; flex-wrap: wrap; gap: var(--e3); margin-top: var(--e4);`;
const Conexoes = styled.ul`margin: var(--e3) 0; padding-left: 18px;`;

/**
 * @param {object} props
 * @param {object} props.banco      - retorno de `useSincronizacaoBancaria`
 * @param {boolean} props.temEspaco
 */
export default function ConectarBanco({ banco, temEspaco }) {
  const { avisar } = useAviso();
  const { eu } = useEspaco();
  const [situacao, setSituacao] = useState(null);
  const [falhou, setFalhou] = useState(false);
  const [janela, setJanela] = useState(null); // null | 'cadastrar' | 'adicionar' | 'trocar' | 'remover'
  const [ocupado, setOcupado] = useState(''); // '' | 'testando' | 'removendo'

  const carregar = useCallback(() => obterCredenciais().then(
    (dados) => { setSituacao(dados); setFalhou(false); },
    () => setFalhou(true),
  ), []);
  useEffect(() => { carregar(); }, [carregar]);

  const testar = async () => {
    setOcupado('testando');
    try {
      const { ok, erro } = await testarCredenciais();
      avisar(ok ? 'Tudo certo: o Waltrix consegue ler os seus bancos.' : `${erro} Troque as chaves ou autorize o banco de novo no Meu Pluggy.`, { tipo: ok ? 'ok' : 'erro' });
    } catch (erro) {
      avisar(erro?.response?.data?.erro || 'Não foi possível testar agora. Tente de novo em alguns minutos.', { tipo: 'erro' });
    } finally {
      setOcupado('');
    }
  };

  const remover = async () => {
    setOcupado('removendo');
    try {
      await removerCredenciais();
      setJanela(null);
      avisar('Bancos desconectados. Os lançamentos que já tinham chegado continuam aqui.');
      await Promise.all([carregar(), banco.verificar()]);
    } catch (erro) {
      avisar(erro?.response?.data?.erro || 'Não foi possível remover. Tente de novo.', { tipo: 'erro' });
    } finally {
      setOcupado('');
    }
  };

  const aoSalvar = (dados) => {
    setSituacao(dados);
    setJanela(null);
    avisar('Bancos conectados. Buscando os lançamentos, o que pode levar alguns minutos.');
    banco.verificar();
  };

  const { origem, configurado, quantidadeDeConexoes: quantas, podeCadastrar } = situacao || {};
  const cadastrado = configurado && origem === 'cadastro';
  const comProblema = banco.conexoes.filter((c) => c.usuario_id === eu.id && (c.erro || c.status === 'atencao'));

  return (
    <Painel aria-labelledby="conectar">
      <TituloSecao id="conectar">{configurado ? 'Os seus bancos' : 'Conectar um banco'}</TituloSecao>
      {falhou && <AvisoFalha onTentar={carregar}>Não foi possível ver a situação dos seus bancos.</AvisoFalha>}
      {!falhou && !situacao && <p role="status">Carregando…</p>}

      {configurado && (
        <>
          <p>{quantas === 1 ? 'Um banco conectado' : `${quantas} bancos conectados`} pelo Meu Pluggy{origem === 'ambiente' && ', com as chaves guardadas no servidor'}.</p>
          {comProblema.length > 0 && (
            <Conexoes aria-label="Bancos com problema">
              {comProblema.map((c) => (
                <li key={c.id}>{c.nome}: {c.erro || 'o banco pede atenção. Autorize de novo no Meu Pluggy.'}</li>
              ))}
            </Conexoes>
          )}
          <Nota>
            O Meu Pluggy busca nos bancos sozinho, uma vez por dia, e o Waltrix traz o que chegou quando você abre o app. Para ver
            um gasto de agora, atualize o banco no <a href="https://meu.pluggy.ai" target="_blank" rel="noopener noreferrer">Meu Pluggy</a> e
            depois toque em Atualizar agora.
          </Nota>
          <Nota as="div" role="status">{banco.sincronizando ? 'Buscando no banco. Pode levar um minuto.' : banco.mensagem}</Nota>
          <Botoes>
            {cadastrado && <Botao $variante="principal" onClick={() => setJanela('adicionar')}><Plus size={18} aria-hidden="true" />Adicionar outro banco</Botao>}
            <Botao onClick={() => { if (!banco.sincronizando) banco.sincronizarAgora(); }} aria-disabled={banco.sincronizando}>
              {banco.sincronizando ? 'Buscando no banco…' : 'Atualizar agora'}
            </Botao>
            <Botao onClick={testar} disabled={Boolean(ocupado)}>{ocupado === 'testando' ? 'Testando…' : 'Testar conexão'}</Botao>
            {cadastrado && <Botao onClick={() => setJanela('trocar')}>Trocar chaves ou bancos</Botao>}
            {cadastrado && <Botao $variante="perigo" onClick={() => setJanela('remover')}>Desconectar</Botao>}
          </Botoes>
        </>
      )}

      {situacao && !configurado && (
        <>
          <Passos>
            <li><strong>1. No Meu Pluggy</strong>Entre em meu.pluggy.ai e autorize o seu banco com o seu CPF. Você escolhe o que compartilhar.</li>
            <li><strong>2. Em Acesso à API</strong>Escolha o banco e copie o Client ID, o Client Secret e o código da conexão.</li>
            <li><strong>3. Aqui no Waltrix</strong>Cadastre as chaves. {temEspaco ? 'O banco aparece para os dois.' : 'O saldo e os gastos chegam sozinhos.'}</li>
          </Passos>
          {podeCadastrar ? (
            <Botao $variante="principal" onClick={() => setJanela('cadastrar')}><Link2 size={18} aria-hidden="true" />Cadastrar as chaves</Botao>
          ) : (
            <Nota>
              {temEspaco
                ? 'O servidor ainda não está pronto para guardar chaves de banco com segurança. Enquanto isso, importe o extrato em PDF em Lançamentos.'
                : 'A conexão com o banco abre quando a casa tem duas pessoas. Enquanto isso, importe o extrato em PDF em Lançamentos.'}
            </Nota>
          )}
        </>
      )}

      {['cadastrar', 'adicionar', 'trocar'].includes(janela) && <FormularioDeChaves modo={janela} aoSalvar={aoSalvar} aoFechar={() => setJanela(null)} />}
      {janela === 'remover' && (
        <Dialogo titulo="Desconectar os seus bancos?" aoFechar={() => setJanela(null)} bloqueado={ocupado === 'removendo'}>
          <p style={{ margin: 0 }}>As chaves são apagadas e o saldo e as faturas saem do app. Os lançamentos que já chegaram continuam.</p>
          <Acoes>
            <Botao onClick={() => setJanela(null)} disabled={ocupado === 'removendo'}>Manter</Botao>
            <Botao $variante="perigo" onClick={remover} disabled={ocupado === 'removendo'}>{ocupado === 'removendo' ? 'Desconectando…' : 'Desconectar'}</Botao>
          </Acoes>
        </Dialogo>
      )}
    </Painel>
  );
}
