import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Produkcja: frontend budowany do frontend/dist i serwowany przez backend (Express) pod tym samym adresem.
// Tryb deweloperski (npm run dev): zapytania /api są przekierowywane na backend na porcie 4000.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: process.env.VITE_PROXY_TARGET || 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
  // Testy komponentów (Vitest + Testing Library) — szczegóły: docs/07-testy.md
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.js',
    env: { TZ: 'Europe/Warsaw' },
  },
});
