// Serviço: metas
// Responsabilidade: limites de gasto por categoria. O servidor é a única fonte, por competência; o
//   mês sem orçamento próprio herda o anterior. A leitura vem junto do extrato (services/extratos).
// Depende de: api.js, services/extratos

import api from './api';
import { limparExtratos } from './extratos';
import { GASTOS_FIXOS_PREFIX } from '../constants/gastosFixos';
import { ehCategoriaDeGasto } from '../components/dashboard/dashboardUtils';

const CHAVE_METAS = (userKey) => `webwallet_metas:${userKey}`;
const CHAVE_GASTOS_FIXOS = (userKey) => `webwallet_gastos_fixos_metas:${userKey}`;

/** Só limites positivos de categorias orçáveis. Zero quer dizer "sem limite" e não é gravado. */
const sanitizar = (limites) => Object.fromEntries(
  Object.entries(limites)
    .map(([categoria, valor]) => [categoria, Number(valor)])
    .filter(([categoria, valor]) => ehCategoriaDeGasto(categoria) && Number.isFinite(valor) && valor > 0),
);

/**
 * Limites do servidor com as edições por cima. O que a tela não mostra (categoria oculta, gasto fixo
 * antigo) vem do servidor e é preservado ao salvar.
 * @param {Record<string, number>} servidor
 * @param {Record<string, number|string>} edicoes - vazio ou zero remove o limite
 */
export const combinarLimites = (servidor, edicoes) => sanitizar({ ...servidor, ...edicoes });

/**
 * Grava os limites do mês, que valem também para os seguintes até a pessoa mudar.
 * @throws quando a API falha: quem chama precisa avisar
 */
export const salvarLimites = async (competencia, limites) => {
  await api.put(`/wallet/${competencia}/limites`, { limites: sanitizar(limites) });
  limparExtratos();
};

const lerJson = (chave) => {
  try { return JSON.parse(localStorage.getItem(chave)) || {}; } catch { return {}; }
};

/**
 * Metas que versões antigas guardavam só no navegador: são enviadas uma vez, sem sobrescrever as do
 * servidor, e apagadas daqui só depois de ele confirmar. Em falha, fica para a próxima abertura.
 * @param {string} userKey
 * @param {string} competencia - mês atual
 */
export const enviarMetasLocais = async (userKey, competencia) => {
  const chaves = [CHAVE_METAS(userKey), CHAVE_GASTOS_FIXOS(userKey)];
  if (chaves.every((chave) => localStorage.getItem(chave) === null)) return;
  const fixos = Object.entries(lerJson(chaves[1])).map(([chave, valor]) => [GASTOS_FIXOS_PREFIX + chave, valor]);
  const limites = sanitizar({ ...lerJson(chaves[0]), ...Object.fromEntries(fixos) });
  if (Object.keys(limites).length) {
    await api.put(`/wallet/${competencia}/limites`, { limites, somenteNovos: true });
    limparExtratos();
  }
  chaves.forEach((chave) => localStorage.removeItem(chave));
};
