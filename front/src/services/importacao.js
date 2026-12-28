// Serviço: importacao
// Responsabilidade: importar um extrato em PDF: ler, marcar o que já está lançado e gravar. Também leva
//   para a conta o que versões antigas guardavam só no navegador.
// Depende de: api.js, services/extratos, utils (categorizador, duplicatas, transaction)

import api from './api';
import { carregarMeses, limparExtratos } from './extratos';
import { sugerirCategorias } from './lancamentos';
import { gerarChaveTransacao, prepararTransacoesImportadas } from '../utils/categorizador';
import { marcarDuplicatas } from '../utils/duplicatas';
import { dataCivil } from '../utils/transaction';
import { CATEGORIA_INVESTIMENTO } from '../utils/aportes';
import { competenciaHoje, getTransactionCompetencia, getTransactionRawDate } from '../components/dashboard/dashboardUtils';

/** O mesmo limite da rota. */
const MAXIMO_DE_SUGESTOES = 1000;

/**
 * O que já está lançado nos meses. Falha interrompe: sem saber o que existe, importar poderia lançar
 * tudo em dobro.
 */
const lancadosEm = async (competencias) => {
  const unicas = [...new Set(competencias.filter(Boolean))];
  const meses = await carregarMeses(unicas, { ignorarCache: true });
  if (meses.some((mes) => mes.falhou)) {
    throw new Error('Não foi possível conferir o que já está lançado. Tente importar de novo.');
  }
  return meses.flatMap((mes) => mes.extrato.transacoes);
};

const gravar = async (transacoes) => {
  const { data } = await api.post('/wallet/transacoes/importar', { transacoes });
  limparExtratos();
  return data?.transacoes || [];
};

/**
 * Troca a categoria deduzida do texto pela que a casa já ensinou (EC-10). É só uma ajuda: sem resposta do
 * servidor, a importação segue com a deduzida.
 */
export const aplicarAprendidas = async (transacoes) => {
  const sugestoes = await sugerirCategorias(transacoes.slice(0, MAXIMO_DE_SUGESTOES).map(({ descricao, tipo }) => ({
    descricao: String(descricao || '').slice(0, 500), tipo,
  }))).catch(() => []);
  return transacoes.map((t, i) => (sugestoes[i] ? { ...t, categoria: sugestoes[i], aprendida: true } : t));
};

/**
 * Lê o PDF e devolve o que revisar, com as possíveis duplicatas desmarcadas.
 * @param {File} arquivo
 * @param {Set<string>} importadas - chaves do que já foi importado neste navegador
 */
export const lerExtrato = async (arquivo, importadas) => {
  // O leitor de PDF é pesado: só é baixado aqui, quando alguém importa um extrato.
  const [{ extractTextFromPdf }, { parseBankStatement }] = await Promise.all([
    import('../utils/pdfExtractor'),
    import('../utils/bankStatementParser'),
  ]).catch(() => {
    throw new Error('Não foi possível abrir o leitor de PDF. Recarregue a página e tente de novo.');
  });
  const lido = await parseBankStatement(await extractTextFromPdf(arquivo));
  const preparadas = prepararTransacoesImportadas(lido.transacoes);
  if (!preparadas.length) throw new Error('Nenhuma transação identificada neste extrato');

  const lancadas = await lancadosEm(preparadas.map((t) => t.data?.slice(0, 7)));
  const transacoes = marcarDuplicatas(await aplicarAprendidas(preparadas), lancadas, importadas);
  return { ...lido, transacoes, total_transacoes: transacoes.length };
};

/** Linhas marcadas que ainda não podem ser gravadas: aporte sem destino (RW-1). */
export const semDestino = (transacoes, destinos) =>
  transacoes.filter((t) => t.incluir && t.categoria === CATEGORIA_INVESTIMENTO && !destinos[t.idLocal]);

/**
 * Grava as linhas marcadas.
 * @param {object[]} transacoes
 * @param {Record<string, object>} destinos - idLocal → destino do aporte
 * @returns {Promise<{ gravadas: object[], chaves: string[] }>}
 */
export const gravarImportacao = async (transacoes, destinos) => {
  const marcadas = transacoes.filter((t) => t.incluir);
  const gravadas = await gravar(marcadas.map((t) => ({
    tipo: t.tipo, categoria: t.categoria, valor: Number(t.valor), descricao: t.descricao,
    tags: Array.isArray(t.tags) ? t.tags : [],
    competencia: t.data?.slice(0, 7) || competenciaHoje(), data_hora: t.data,
    ...(t.categoria === CATEGORIA_INVESTIMENTO ? destinos[t.idLocal] : {}),
  })));
  return { gravadas, chaves: marcadas.map(gerarChaveTransacao) };
};

/**
 * Leva para a conta as importações que versões antigas guardavam no navegador, sem repetir o que o
 * servidor já tem.
 * @param {object[]} antigas
 * @param {() => void} apagarLocais - chamado assim que o servidor confirma
 * @returns {Promise<object[]>} o que foi gravado
 */
export const migrarImportacoesLocais = async (antigas, apagarLocais) => {
  const lancadas = await lancadosEm(antigas.map(getTransactionCompetencia));
  const existentes = new Set(lancadas.map((t) => gerarChaveTransacao({
    data: dataCivil(getTransactionRawDate(t)), valor: t.valor, descricao: t.descricao,
  })));
  const novas = antigas.flatMap((t) => {
    const competencia = getTransactionCompetencia(t);
    const data = String(getTransactionRawDate(t) || '').slice(0, 10);
    const chave = gerarChaveTransacao({ data, valor: t.valor, descricao: t.descricao });
    if (!competencia || existentes.has(chave)) return [];
    existentes.add(chave);
    return [{
      tipo: t.tipo, categoria: t.categoria, valor: Number(t.valor), descricao: t.descricao,
      tags: Array.isArray(t.tags) ? t.tags : [], competencia, data_hora: data,
    }];
  });
  if (!novas.length) { apagarLocais(); return []; }

  const { data } = await api.post('/wallet/transacoes/importar', { transacoes: novas });
  // Apaga antes de qualquer outra coisa: já está no servidor.
  apagarLocais();
  limparExtratos();
  return data?.transacoes || [];
};
