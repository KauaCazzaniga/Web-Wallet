/* eslint-disable react-refresh/only-export-components */
// Contexto: EspacoContext
// Responsabilidade: quem são as pessoas da casa, a cor de cada uma e o jeito de quem está usando.
//   Publica `data-jeito` no <html>, de onde os tokens tiram cor de ação, fundo e cantos.
// Depende de: AuthContext, services/espaco, utils/pessoas

import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AuthContext } from './AuthContext';
import { obterEspaco, salvarPreferencias } from '../services/espaco';
import { montarPessoas } from '../utils/pessoas';

/** Último jeito visto neste aparelho: evita abrir com a cor errada enquanto o servidor responde. */
const CHAVE_JEITO = '@WebWallet:jeito';
const JEITO_PADRAO = { cor: 'azul', formato: 'linhas' };

const lerJeito = () => {
  try { return { ...JEITO_PADRAO, ...JSON.parse(localStorage.getItem(CHAVE_JEITO)) }; } catch { return JEITO_PADRAO; }
};

export const EspacoContext = createContext(null);

export function EspacoProvider({ children }) {
  const { user } = useContext(AuthContext);
  const usuarioId = user?._id ? String(user._id) : null;
  const [espaco, setEspaco] = useState(null);
  // De quem foi a carga que falhou: a falha de uma conta não vale para a próxima que entrar.
  const [falhouPara, setFalhouPara] = useState(null);
  const [jeitoGuardado, setJeitoGuardado] = useState(lerJeito);
  // Só a carga mais recente vale: a pessoa pode sair e entrar com outra conta no meio.
  const cargaRef = useRef(0);

  const receber = useCallback((dados) => {
    cargaRef.current += 1;
    setEspaco(dados?.membros?.length ? dados : null);
    setFalhouPara(null);
  }, []);

  const recarregar = useCallback(() => {
    cargaRef.current += 1;
    const carga = cargaRef.current;
    if (!usuarioId) return Promise.resolve();
    return obterEspaco().then(
      (dados) => { if (carga === cargaRef.current) receber(dados); },
      () => { if (carga === cargaRef.current) setFalhouPara(usuarioId); },
    );
  }, [usuarioId, receber]);

  useEffect(() => { recarregar(); }, [recarregar]);

  // O espaço guardado pode ser de quem acabou de sair: só vale se incluir quem está logado.
  const valido = espaco?.membros.some((m) => m.voce && String(m.id) === usuarioId) ? espaco : null;
  const falhou = usuarioId !== null && falhouPara === usuarioId;
  const [nome, email] = [user?.name, user?.email];

  // Sem o espaço (carregando, falha ou servidor antigo), a pessoa logada basta para a tela funcionar.
  const pessoas = useMemo(() => montarPessoas(valido?.membros
    || (usuarioId ? [{ id: usuarioId, nome, email, voce: true, ...jeitoGuardado }] : [])),
  [valido, usuarioId, nome, email, jeitoGuardado]);

  const eu = pessoas.find((p) => p.voce) || null;
  const { cor, formato } = eu || JEITO_PADRAO;

  useEffect(() => {
    if (!usuarioId) return;
    localStorage.setItem(CHAVE_JEITO, JSON.stringify({ cor, formato }));
  }, [usuarioId, cor, formato]);
  // Só as telas de dentro têm jeito; o login e a página inicial ficam no padrão.
  useLayoutEffect(() => { document.documentElement.dataset.jeito = usuarioId ? cor : 'azul'; }, [usuarioId, cor]);

  /**
   * Muda na hora e volta atrás se o servidor recusar.
   * @throws quando a API falha: quem chama precisa avisar
   */
  const definirJeito = useCallback(async (escolhas) => {
    const anterior = valido;
    const aplicar = (dados) => ({ ...dados, membros: dados.membros.map((m) => (m.voce ? { ...m, ...escolhas } : m)) });
    if (anterior) setEspaco(aplicar(anterior));
    try {
      receber(await salvarPreferencias(escolhas));
      setJeitoGuardado((j) => ({ ...j, ...escolhas }));
    } catch (erro) {
      if (anterior) setEspaco(anterior);
      throw erro;
    }
  }, [valido, receber]);

  const valor = useMemo(() => ({
    pessoas,
    eu,
    outra: pessoas.find((p) => !p.voce) || null,
    /** Pelo ID do dono; quem não está na lista cai na pessoa logada. */
    pessoaDe: (id) => pessoas.find((p) => p.id === String(id)) || eu,
    temEspaco: pessoas.length > 1,
    convite: valido?.convite || null,
    podeConvidar: Boolean(valido?.podeConvidar),
    carregando: Boolean(usuarioId) && !valido && !falhou,
    falhou,
    recarregar,
    receber,
    definirJeito,
  }), [pessoas, eu, valido, usuarioId, falhou, recarregar, receber, definirJeito]);

  return <EspacoContext.Provider value={valor}>{children}</EspacoContext.Provider>;
}

export const useEspaco = () => {
  const contexto = useContext(EspacoContext);
  if (!contexto) throw new Error('useEspaco precisa ser usado dentro de EspacoProvider.');
  return contexto;
};
