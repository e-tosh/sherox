import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));
// Public path of the app. Must match BASE_PATH in backend/.env. "/servey-play/" → game at /servey-play/, dashboard at /servey-play/admin/.
const BASE = `/${(process.env.BASE_PATH ?? '/servey-play').replace(/^\/+|\/+$/g, '')}/`.replace(/^\/\/$/, '/');

// Two pages, one build:
//   {BASE}        public game          (index.html)
//   {BASE}admin/  private dashboard    (admin/index.html; its data APIs need an admin session)
export default defineConfig({
  base: BASE,
  resolve: { alias: { '@survey': r('../backend/survey') } },
  server: {
    port: 5180,
    strictPort: true,
    fs: { allow: ['..'] },
    proxy: { [`${BASE}api`]: 'http://127.0.0.1:8000', [`${BASE}admin/api`]: 'http://127.0.0.1:8000' },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    sourcemap: false, // no source maps on the public server
    rollupOptions: {
      input: { play: r('index.html'), admin: r('admin/index.html') },
    },
  },
});
