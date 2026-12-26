// Componente: carregarPagina (utils)
// Responsabilidade: baixar o pedaço de uma rota e se recuperar quando ele não existe mais
//   (o app foi publicado de novo com a aba aberta)
// Depende de: nada (APIs do navegador)

const CHAVE_RECARGA = 'webwallet_recarga_versao';
/** Uma recarga automática nesse intervalo: se não resolver, o usuário vê o erro. */
const INTERVALO_RECARGA_MS = 60 * 1000;
const ESPERA_SERVICE_WORKER_MS = 5000;

const podeRecarregar = () => {
  // Sem internet a recarga só trocaria a tela atual por uma vazia.
  if (navigator.onLine === false) return false;
  try {
    const ultima = Number(sessionStorage.getItem(CHAVE_RECARGA)) || 0;
    if (Date.now() - ultima < INTERVALO_RECARGA_MS) return false;
    sessionStorage.setItem(CHAVE_RECARGA, String(Date.now()));
    return true;
  } catch {
    // Sem onde guardar a tentativa não há como evitar um ciclo de recargas.
    return false;
  }
};

/**
 * Traz a versão nova do service worker antes da recarga. Sem isso, o antigo devolveria o
 * `index.html` antigo, que aponta para os mesmos arquivos que já não existem.
 */
const atualizarServiceWorker = async () => {
  const registro = await navigator.serviceWorker?.getRegistration();
  if (!registro) return;
  await registro.update();
  const novo = registro.installing;
  if (!novo) return;
  await new Promise((resolve) => {
    novo.addEventListener('statechange', () => {
      if (novo.state === 'activated' || novo.state === 'redundant') resolve();
    });
  });
};

const limiteDeEspera = () => new Promise((resolve) => {
  setTimeout(resolve, ESPERA_SERVICE_WORKER_MS);
});

/**
 * Embrulha o `import()` de uma rota para uso com `React.lazy`.
 * @param {() => Promise<object>} importar
 * @param {() => void} [recarregar]
 * @returns {() => Promise<object>}
 */
export const carregarPagina = (importar, recarregar = () => window.location.reload()) => async () => {
  try {
    return await importar();
  } catch (causa) {
    if (!podeRecarregar()) {
      throw new Error('Não foi possível baixar esta tela. Verifique sua internet.', { cause: causa });
    }
    await Promise.race([atualizarServiceWorker().catch(() => {}), limiteDeEspera()]);
    recarregar();
    // A página está saindo: segue na tela de espera em vez de piscar um erro.
    return new Promise(() => {});
  }
};
