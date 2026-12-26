import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'
import { VitePWA } from 'vite-plugin-pwa'
import { FORA_DA_INSTALACAO, REGRAS_DE_CACHE } from './src/pwa/regrasDeCache.js'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      workbox: {
        // Arquivos do app: cache-first
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        globIgnores: FORA_DA_INSTALACAO,
        runtimeCaching: REGRAS_DE_CACHE,
        // Não cacheia o sw e o manifest
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api/],
      },
      manifest: {
        name: 'Waltrix',
        short_name: 'Waltrix',
        description: 'Controle financeiro pessoal',
        theme_color: '#2563eb',
        background_color: '#04101f',
        display: 'standalone',
        icons: [
          { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: (id) => {
          if (id.includes('pdfjs-dist'))                                         return 'vendor-pdf';
          if (id.includes('recharts'))                                           return 'vendor-charts';
          // `node_modules/motion` e não `motion`: a fundação de movimento do projeto
          // mora em `src/motion/` e cairia neste chunk por engano.
          if (id.includes('node_modules/motion'))                                return 'vendor-motion';
          if (id.includes('styled-components') || id.includes('lucide-react'))   return 'vendor-ui';
          if (id.includes('react-router-dom') || id.includes('react-dom') || id.includes('/react/')) return 'vendor-react';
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
    // Os testes de interação (userEvent + RTL no Dashboard) encadeiam vários clicks/types;
    // sob a carga da suíte rodando em paralelo eles estouram o default de 5s e falham de
    // forma intermitente, mesmo passando isolados. 20s remove a flakiness sem mascarar
    // travamento real.
    testTimeout: 20000,
  },
})
