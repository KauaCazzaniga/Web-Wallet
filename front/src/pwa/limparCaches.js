// Módulo: limparCaches (PWA)
// Responsabilidade: apagar do navegador respostas da API guardadas pelo service worker
// Depende de: pwa/regrasDeCache

import { CACHE_LEITOR_PDF } from './regrasDeCache';

/** Só o que é igual para todo mundo: arquivos do app e o leitor de PDF. */
const ehPublico = (nome) => nome.startsWith('workbox-precache') || nome === CACHE_LEITOR_PDF;

/**
 * Roda ao abrir o app e ao sair. Versões anteriores guardavam `/api/wallet` no cache
 * `api-wallet`, que continua no aparelho até ser apagado. Nunca lança.
 * @returns {Promise<void>}
 */
export const limparCachesDeDados = async () => {
  if (!('caches' in window)) return;
  try {
    const nomes = await caches.keys();
    await Promise.all(nomes.filter((nome) => !ehPublico(nome)).map((nome) => caches.delete(nome)));
  } catch (erro) {
    console.error('[limparCachesDeDados]', erro);
  }
};
