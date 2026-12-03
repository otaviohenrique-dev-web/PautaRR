import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const sharedDir = fileURLToPath(new URL('../shared/src', import.meta.url));
const apiTarget = process.env.VITE_API_TARGET ?? 'http://localhost:3000';

/**
 * Em desenvolvimento, troca __PUBLIC_ORIGIN__ (Open Graph) pelo endereço do
 * servidor do Vite. No build, o marcador fica no HTML e o backend o substitui
 * pelo endereço público em cada resposta.
 */
function devPublicOrigin(): Plugin {
  return {
    name: 'pauta-rr-dev-public-origin',
    apply: 'serve',
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        const local = ctx.server?.resolvedUrls?.local[0] ?? 'http://localhost:5173/';
        return html.replaceAll('__PUBLIC_ORIGIN__', local.replace(/\/$/, ''));
      },
    },
  };
}

export default defineConfig({
  plugins: [react(), devPublicOrigin()],
  resolve: {
    alias: { '@shared': sharedDir },
  },
  server: {
    port: 5173,
    strictPort: true,
    fs: { allow: ['..'] },
    proxy: {
      '/api': { target: apiTarget },
      '/health': { target: apiTarget },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
  },
});
