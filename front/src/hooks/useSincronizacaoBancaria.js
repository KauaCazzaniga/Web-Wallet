// Hook: useSincronizacaoBancaria
// Responsabilidade: ler o status da conexão bancária, sincronizar (ao abrir ou pelo botão),
//   uma conexão por vez, e manter os saldos das contas. Nenhuma falha daqui bloqueia a tela.
// Depende de: services/pluggy, utils/contas

import { useCallback, useEffect, useRef, useState } from 'react';
import { listarContas, obterStatusPluggy, sincronizarConexao } from '../services/pluggy';
import { resumirSincronizacao } from '../utils/contas';

/** Uma tentativa automática por conexão nesse intervalo, mesmo que ela falhe. */
export const INTERVALO_AUTOMATICO_MS = 15 * 60 * 1000;

// No módulo, e não no hook: trocar de tela remonta o componente, e uma conexão
// com erro continua com `precisaSincronizar: true`. Sem esta memória cada volta dispararia
// de novo.
const ultimasTentativas = new Map();

/** Só para testes. */
export const limparTentativas = () => ultimasTentativas.clear();

const CONTAS_VAZIAS = { contas: [], totalDisponivel: 0, totalCartoes: 0, totalFaturas: 0 };

/** Traduz a falha de uma conexão. 409 e tempo esgotado significam "ainda rodando". */
function classificarFalha(erro) {
  if (erro?.response?.status === 409) return 'ocupada';
  if (erro?.code === 'ECONNABORTED') return 'demorada';
  return 'erro';
}

/**
 * @param {{ onSincronizado?: Function }} opcoes - chamado quando há dados novos para reler
 *   (as telas limpam o cache de extratos, que recarrega o mês em silêncio)
 * @returns {{ disponivel: boolean, configurado: boolean, conexoes: object[], contas: object[],
 *   totalDisponivel: number, totalCartoes: number, carregandoContas: boolean, erroContas: boolean,
 *   sincronizando: boolean, conexaoAtual: string|null, mensagem: string,
 *   sincronizarAgora: Function, recarregarContas: Function, verificar: Function }}
 */
export function useSincronizacaoBancaria({ onSincronizado } = {}) {
  const [status, setStatus] = useState(null);
  const [resumoContas, setResumoContas] = useState(CONTAS_VAZIAS);
  const [carregandoContas, setCarregandoContas] = useState(true);
  const [erroContas, setErroContas] = useState(false);
  const [sincronizando, setSincronizando] = useState(false);
  const [conexaoAtual, setConexaoAtual] = useState(null);
  const [mensagem, setMensagem] = useState('');

  const montadoRef = useRef(false);
  const iniciadoRef = useRef(false);
  const ocupadoRef = useRef(false);
  // O usuário pode trocar de mês durante a sincronização: ao terminar, vale o callback do
  // mês que está na tela, não o de quando ela começou.
  const onSincronizadoRef = useRef(onSincronizado);
  useEffect(() => { onSincronizadoRef.current = onSincronizado; }, [onSincronizado]);

  const recarregarContas = useCallback(async () => {
    try {
      const dados = await listarContas();
      if (!montadoRef.current) return;
      setResumoContas({
        contas: Array.isArray(dados?.contas) ? dados.contas : [],
        totalDisponivel: Number(dados?.totalDisponivel) || 0,
        totalCartoes: Number(dados?.totalCartoes) || 0,
        totalFaturas: Number(dados?.totalFaturas) || 0,
      });
      setErroContas(false);
    } catch {
      if (montadoRef.current) setErroContas(true);
    } finally {
      if (montadoRef.current) setCarregandoContas(false);
    }
  }, []);

  const lerStatus = useCallback(async () => {
    const dados = await obterStatusPluggy();
    if (montadoRef.current) setStatus(dados);
    return dados;
  }, []);

  /** Percorre as conexões em sequência e relê tudo uma única vez no fim. */
  const executar = useCallback(async (conexoes, { forcarColeta }) => {
    if (ocupadoRef.current || conexoes.length === 0) return;
    ocupadoRef.current = true;
    setSincronizando(true);
    setMensagem('');

    const resultados = [];
    for (const conexao of conexoes) {
      // Saiu da tela: a conexão em curso termina no servidor, as próximas não começam.
      if (!montadoRef.current) break;
      setConexaoAtual(conexao.id);
      ultimasTentativas.set(conexao.id, Date.now());
      try {
        const resposta = await sincronizarConexao(conexao.id, { forcarColeta });
        resultados.push({ situacao: 'ok', novos: resposta?.novos, coleta: resposta?.coleta });
      } catch (erro) {
        resultados.push({ situacao: classificarFalha(erro) });
        // Perdeu o acesso à integração: some da tela em vez de insistir.
        if (erro?.response?.status === 403) {
          if (montadoRef.current) setStatus(null);
          break;
        }
      }
    }

    ocupadoRef.current = false;
    if (!montadoRef.current) return;

    // Mesmo com falha parcial pode haver dado gravado, então a releitura é sempre feita.
    await Promise.allSettled([
      lerStatus(),
      recarregarContas(),
      Promise.resolve().then(() => onSincronizadoRef.current?.()),
    ]);
    if (!montadoRef.current) return;
    setMensagem(resumirSincronizacao(resultados));
    setConexaoAtual(null);
    setSincronizando(false);
  }, [lerStatus, recarregarContas]);

  /** Lê as contas e a situação e, se os dados estiverem velhos, sincroniza. */
  const verificar = useCallback(async () => {
    // As contas são da casa: aparecem mesmo para quem não conectou nenhum banco.
    recarregarContas();
    let dados;
    try {
      dados = await lerStatus();
    } catch {
      return; // Sem status, a tela segue sem o botão de atualizar.
    }
    if (!montadoRef.current || !dados?.disponivel || !dados.configurado || !dados.precisaSincronizar) return;

    const agora = Date.now();
    await executar((dados.conexoes || []).filter(({ id }) => {
      const ultima = ultimasTentativas.get(id);
      return ultima === undefined || agora - ultima >= INTERVALO_AUTOMATICO_MS;
    }), { forcarColeta: false });
  }, [executar, lerStatus, recarregarContas]);

  useEffect(() => {
    montadoRef.current = true;
    // StrictMode monta duas vezes e preserva as refs: a segunda passagem só remarca
    // `montadoRef`, sem repetir leitura nem sincronização.
    if (!iniciadoRef.current) {
      iniciadoRef.current = true;
      verificar();
    }
    return () => { montadoRef.current = false; };
  }, [verificar]);

  const conexoes = Array.isArray(status?.conexoes) ? status.conexoes : [];

  const sincronizarAgora = () => executar(conexoes, { forcarColeta: true });

  return {
    disponivel: Boolean(status?.disponivel),
    configurado: Boolean(status?.configurado),
    conexoes,
    ...resumoContas,
    carregandoContas,
    erroContas,
    sincronizando,
    conexaoAtual,
    mensagem,
    sincronizarAgora,
    recarregarContas,
    /** Depois de cadastrar, trocar ou remover as chaves do banco. */
    verificar,
  };
}
