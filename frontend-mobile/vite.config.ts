import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: '/cliente/',
  resolve: {
    dedupe: ['react', 'react-dom', 'react-router-dom'],
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.png'],
      manifest: {
        name: 'Hiperdinâmica – Vistoria Solar',
        short_name: 'HD Vistoria',
        description: 'Envie sua vistoria solar de forma rápida e fácil',
        theme_color: '#1A7A2E',
        background_color: '#F5F7F5',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/cliente/',
        icons: [
          { src: '/icon.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/.*\/api\//,
            handler: 'NetworkFirst',
            options: { cacheName: 'api-cache', networkTimeoutSeconds: 10 },
          },
        ],
      },
    }),
  ],
  build: { outDir: 'dist', sourcemap: false },
  server: { port: 3001, proxy: { '/api': 'http://localhost:8000' } },
});
