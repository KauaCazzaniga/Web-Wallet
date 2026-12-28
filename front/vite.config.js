import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { FORA_DA_INSTALACAO, REGRAS_DE_CACHE } from './src/pwa/regrasDeCache.js'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeManifestIcons: false,
      injectRegister: 'auto',
      workbox: {
        // Arquivos do app: cache-first
        // Sem PNG: os do ícone quem baixa é o aparelho, uma vez, ao instalar.
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
        globIgnores: FORA_DA_INSTALACAO,
        runtimeCaching: REGRAS_DE_CACHE,
        // Não cacheia o sw e o manifest
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api/],
      },
      manifest: {
        lang: 'pt-BR',
        name: 'Waltrix',
        short_name: 'Waltrix',
        description: 'Controle financeiro pessoal',
        theme_color: '#28608F',
        background_color: '#FBFCFE',
        display: 'standalone',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          // O Android recorta este no formato do aparelho: o desenho fica na área que nunca é cortada.
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  build: {
    rolldownOptions: {
      output: {
        // Cada grupo leva junto as dependências do que casou. React vem primeiro (maior
        // `priority`): senão ele cai no pacote de outra biblioteca, e toda rota passa a baixá-la.
        codeSplitting: {
          groups: [
            { name: 'vendor-react',  priority: 5, test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/ },
            { name: 'vendor-ui',     priority: 4, test: /node_modules[\\/](styled-components|lucide-react)[\\/]/ },
            { name: 'vendor-pdf',    priority: 1, test: /node_modules[\\/]pdfjs-dist[\\/]/ },
          ],
        },
      },
    },
  },
  server: {
    proxy: {
      '/api': {
        target: 'https://www.waltrix.com.br',
        changeOrigin: true,
        secure: true,
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq) => {
            proxyReq.setHeader('Origin', 'https://www.waltrix.com.br');
            proxyReq.setHeader('Referer', 'https://www.waltrix.com.br/');
          });
        },
      },
    },
  },
  optimizeDeps: {
    include: ['pdfjs-dist/legacy/build/pdf'],
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test-setup.js',
    // Os testes de interação (userEvent + RTL nas páginas) encadeiam vários clicks/types;
    // sob a carga da suíte rodando em paralelo eles estouram o default de 5s e falham de
    // forma intermitente, mesmo passando isolados. 20s remove a flakiness sem mascarar
    // travamento real.
    testTimeout: 20000,
  },
})
