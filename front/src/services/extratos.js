// Serviço: extratos
// Responsabilidade: extrato de cada mês, com um cache único para todas as telas (Mês,
//   Lançamentos, Relatórios, Investimentos e Configurações). Pedidos iguais em andamento são compartilhados.
// Depende de: api.js, utils/sessao
//
// O cache pertence a quem está logado: trocar o token descarta tudo. Falha nunca é guardada nem vira
// mês vazio: quem chama recebe o erro e decide o que mostrar.

import api from './api';
import { lerToken } from '../utils/sessao';

const VALIDADE_MS = 5 * 60 * 1000;

/** competencia → { extrato, em, velho }. O velho não é servido, mas é o que resta se a rede falhar. */
const guardados = new Map();
/** competencia → Promise do pedido em andamento */
const emCurso = new Map();
const ouvintes = new Set();
let dono = null;
// Muda a cada limpeza: resposta de um pedido anterior à mutação não entra no cache.
let geracao = 0;

/** Descarta tudo, inclusive a reserva para erro. Usado ao sair e ao trocar de pessoa. */
export const esquecerExtratos = () => {
  geracao += 1;
  guardados.clear();
  emCurso.clear();
};

const conferirDono = () => {
  const token = lerToken();
  if (token === dono) return;
  esquecerExtratos();
  dono = token;
};

/**
 * Invalida todos os meses. Obrigatório após qualquer mutação: editar a data, sincronizar ou renomear
 * categoria mexe em meses além do que está na tela. As telas abertas recarregam sozinhas.
 */
export const limparExtratos = () => {
  geracao += 1;
  emCurso.clear();
  guardados.forEach((g) => { g.velho = true; });
  ouvintes.forEach((avisar) => avisar());
};

/** Avisa quando o cache é invalidado. @returns {() => void} para parar de ouvir */
export const aoLimparExtratos = (avisar) => {
  ouvintes.add(avisar);
  return () => ouvintes.delete(avisar);
};

const normalizar = (data) => ({
  transacoes: (data?.transacoes || []).filter((tx) => !tx.deletadoEm),
  limites: data?.limites || {},
});

const buscar = async (competencia) => {
  const minhaGeracao = geracao;
  const { data } = await api.get(`/wallet/extrato/${competencia}`);
  const extrato = normalizar(data);
  if (minhaGeracao === geracao) guardados.set(competencia, { extrato, em: Date.now(), velho: false });
  return extrato;
};

/**
 * Extrato de um mês, do cache quando ainda vale.
 * @param {string} competencia - "YYYY-MM"
 * @param {{ ignorarCache?: boolean }} [opcoes]
 * @returns {Promise<{ transacoes: object[], limites: Record<string, number> }>}
 * @throws quando a API falha
 */
export const obterExtrato = async (competencia, { ignorarCache = false } = {}) => {
  conferirDono();
  const guardado = guardados.get(competencia);
  if (!ignorarCache && guardado && !guardado.velho && Date.now() - guardado.em < VALIDADE_MS) {
    return guardado.extrato;
  }
  if (emCurso.has(competencia)) return emCurso.get(competencia);

  const pedido = buscar(competencia);
  emCurso.set(competencia, pedido);
  const encerrar = () => { if (emCurso.get(competencia) === pedido) emCurso.delete(competencia); };
  pedido.then(encerrar, encerrar);
  return pedido;
};

/** Último extrato carregado do mês, mesmo vencido: para mostrar enquanto a API falha. */
export const ultimoExtrato = (competencia) => {
  conferirDono();
  return guardados.get(competencia)?.extrato || null;
};

/**
 * Vários meses de uma vez. Um mês com falha não derruba os outros e vem marcado, para a tela avisar
 * em vez de somar zero.
 * @param {string[]} competencias
 * @param {{ ignorarCache?: boolean }} [opcoes]
 * @returns {Promise<Array<{ competencia: string, extrato: object|null, falhou: boolean }>>}
 *          com falha, `extrato` traz o último carregado, se houver
 */
export const carregarMeses = (competencias, opcoes) => Promise.all(competencias.map(async (competencia) => {
  try {
    return { competencia, extrato: await obterExtrato(competencia, opcoes), falhou: false };
  } catch {
    return { competencia, extrato: ultimoExtrato(competencia), falhou: true };
  }
}));
