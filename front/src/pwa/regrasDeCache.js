// Módulo: regrasDeCache (PWA)
// Responsabilidade: dizer o que o service worker pode guardar. Usado pelo vite.config.js.
// Depende de: nada (não importar código do app aqui: roda no build)

export const CACHE_LEITOR_PDF = 'pdfjs-cdn';

/**
 * A primeira regra que casa vence. O service worker guarda pela URL e ignora o token, então
 * resposta da API guardada aqui apareceria para o próximo usuário do mesmo navegador.
 */
export const REGRAS_DE_CACHE = [
  { urlPattern: /\/api\//, handler: 'NetworkOnly' },
  {
    urlPattern: /cdnjs\.cloudflare\.com/,
    handler: 'CacheFirst',
    options: {
      cacheName: CACHE_LEITOR_PDF,
      expiration: { maxEntries: 5, maxAgeSeconds: 60 * 60 * 24 * 30 },
      cacheableResponse: { statuses: [0, 200] },
    },
  },
];

/** Pesados e de uso eventual: baixados quando a tela pede, não na instalação do app. */
export const FORA_DA_INSTALACAO = ['**/vendor-pdf-*.js', '**/vendor-charts-*.js'];
