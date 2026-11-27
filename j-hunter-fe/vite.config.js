import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

// https://vite.dev/config/
// In development the app runs on :5173 and proxies /api to j-hunter-be on :5000,
// so no CORS set-up is needed locally. A deployed build calls VITE_API_BASE_URL instead.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    open: false,
    proxy: {
      '/api': process.env.VITE_API_PROXY || 'http://localhost:5000',
    },
  },
});
