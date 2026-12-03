/**
 * Serve o build do frontend (frontend/dist) na mesma origem da API.
 * - Arquivos com hash em /assets: cache longo e imutável.
 * - Rotas da aplicação (sem extensão) recebem index.html (fallback do SPA).
 * - /api e arquivos inexistentes NÃO caem no fallback: devolvem 404 de verdade.
 * - Em index.html, __PUBLIC_ORIGIN__ vira o endereço público (Open Graph).
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import express, { Router, type Request } from 'express';
import type { AppConfig } from '../config.js';

const PLACEHOLDER = /__PUBLIC_ORIGIN__/g;

export function staticRouter(config: AppConfig, distDir: string): Router {
  const router = Router();
  const template = readFileSync(path.join(distDir, 'index.html'), 'utf8');
  const cache = new Map<string, string>();

  const originFor = (req: Request): string => {
    if (config.publicOrigin) return config.publicOrigin;
    return `${req.protocol}://${req.get('host') ?? 'localhost'}`;
  };

  const renderIndex = (req: Request): string => {
    const origin = originFor(req);
    let html = cache.get(origin);
    if (!html) {
      html = template.replace(PLACEHOLDER, origin);
      if (cache.size < 20) cache.set(origin, html);
    }
    return html;
  };

  router.use(
    express.static(distDir, {
      index: false,
      fallthrough: true,
      setHeaders(res, filePath) {
        const rel = path.relative(distDir, filePath).split(path.sep).join('/');
        if (rel.startsWith('assets/')) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        } else {
          res.setHeader('Cache-Control', 'public, max-age=3600');
        }
      },
    }),
  );

  router.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (req.path.startsWith('/api/') || req.path === '/api' || req.path === '/health') return next();
    if (path.extname(req.path) !== '') return next(); // arquivo inexistente → 404
    res.setHeader('Cache-Control', 'no-cache');
    res.type('html').send(renderIndex(req));
  });

  return router;
}
