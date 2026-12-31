import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/* The encryption uses several processor cores. Browsers only allow the shared memory for that on isolated pages. The
   same two headers are in vercel.json. */
const headers = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

export default defineConfig({
  plugins: [react()],
  server: { headers },
  preview: { headers },
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['@fhevm/sdk'] },
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
});
