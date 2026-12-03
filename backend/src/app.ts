import express, { type Express } from 'express';
import type { AppConfig } from './config.js';
import { seedGrades } from './data/seed.js';
import { SessionStore } from './domain/store.js';
import { apiRouter } from './http/api.js';
import { authRouter } from './http/auth.js';
import { apiNotFound, errorHandler, sendError } from './http/errors.js';
import { requireJsonBody, requireSameOrigin, securityHeaders } from './http/security.js';
import { staticRouter } from './http/static.js';

export interface CreatedApp {
  app: Express;
  store: SessionStore;
}

export function createApp(config: AppConfig, options: { now?: () => number } = {}): CreatedApp {
  const store = new SessionStore(
    {
      idleMs: config.sessionIdleMinutes * 60_000,
      maxAgeMs: config.sessionMaxHours * 3_600_000,
      maxSessions: config.maxSessions,
      ...(options.now ? { now: options.now } : {}),
    },
    seedGrades(),
  );

  const app = express();
  app.disable('x-powered-by');
  // Render (e outros provedores) ficam atrás de um proxy reverso.
  app.set('trust proxy', 1);
  app.use(securityHeaders(config));

  if (config.logRequests) {
    app.use((req, res, next) => {
      const start = process.hrtime.bigint();
      res.on('finish', () => {
        const ms = Number(process.hrtime.bigint() - start) / 1e6;
        // Só método, caminho e status: nunca corpo, cookies ou senhas.
        console.log(`${req.method} ${req.path} ${res.statusCode} ${ms.toFixed(1)}ms`);
      });
      next();
    });
  }

  const startedAt = Date.now();
  app.get('/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ status: 'ok', demoMode: config.demoMode, uptimeSeconds: Math.round((Date.now() - startedAt) / 1000) });
  });

  const api = express.Router();
  api.use(requireSameOrigin(config));
  api.use(requireJsonBody);
  api.use(express.json({ limit: '16kb' }));
  api.use(authRouter(store, config));
  api.use(apiRouter(store, config));
  api.use(apiNotFound);
  app.use('/api', api);

  if (config.frontendDist) {
    app.use(staticRouter(config, config.frontendDist));
  }

  app.use((req, res) => {
    sendError(res, 404, 'not_found', `Não encontrado: ${req.path}`);
  });
  app.use(errorHandler(config.nodeEnv !== 'test'));

  return { app, store };
}
