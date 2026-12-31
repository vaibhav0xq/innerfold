import { defineConfig } from 'vite';
export default defineConfig({
  server: { fs: { strict: false }, hmr: false },
  optimizeDeps: { exclude: ['oidn-webgpu'] },
  build: { target: 'esnext' },
});
