import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

// VentureLink AI — frontend dev config
// Backend (apps/api) http://localhost:3000 üzerinde çalışır.
// CORS_ORIGINS=http://localhost:5173 olarak set edilmiş varsayılıyor.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    host: '127.0.0.1',
  },
  preview: {
    port: 5173,
  },
  build: {
    sourcemap: true,
    target: 'es2022',
  },
});
