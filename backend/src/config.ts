/**
 * Configuração por variáveis de ambiente. Veja .env.example e o README.
 */
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface AppConfig {
  nodeEnv: string;
  isProduction: boolean;
  host: string;
  port: number;
  /** Modo demonstração: habilita a conta pública e o acesso rápido. */
  demoMode: boolean;
  /** Segredo usado só no servidor para assinar o cookie de sessão. */
  sessionSecret: string;
  sessionSecretGenerated: boolean;
  /** Endereço público (ex.: https://pauta-rr.onrender.com), sem barra final. */
  publicOrigin: string | null;
  /** Origens aceitas em requisições de escrita (além da própria origem). */
  allowedOrigins: string[];
  cookieSecure: boolean;
  sessionIdleMinutes: number;
  sessionMaxHours: number;
  maxSessions: number;
  /** Pasta com o build do frontend (null = não servir arquivos estáticos). */
  frontendDist: string | null;
  logRequests: boolean;
  loginRateLimit: { max: number; windowMs: number };
}

function bool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value.trim() === '') return fallback;
  return ['1', 'true', 'yes', 'sim', 'on'].includes(value.trim().toLowerCase());
}

function int(value: string | undefined, fallback: number, min: number, max: number): number {
  const n = Number.parseInt(value ?? '', 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function normalizeOrigin(value: string | undefined | null): string | null {
  if (!value || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** Procura a raiz do repositório (pasta que contém frontend/ e backend/). */
export function findRepoRoot(start = path.dirname(fileURLToPath(import.meta.url))): string | null {
  let dir = start;
  for (let i = 0; i < 8; i++) {
    if (existsSync(path.join(dir, 'frontend')) && existsSync(path.join(dir, 'backend'))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const nodeEnv = env.NODE_ENV ?? 'development';
  const isProduction = nodeEnv === 'production';

  let sessionSecret = env.SESSION_SECRET ?? '';
  let sessionSecretGenerated = false;
  if (sessionSecret.length < 32) {
    if (isProduction) {
      throw new Error(
        'SESSION_SECRET ausente ou curto demais (mínimo 32 caracteres). Defina-o no ambiente (no Render, o render.yaml gera um valor automaticamente).',
      );
    }
    sessionSecret = randomBytes(48).toString('base64url');
    sessionSecretGenerated = true;
  }

  const publicOrigin = normalizeOrigin(env.PUBLIC_ORIGIN) ?? normalizeOrigin(env.RENDER_EXTERNAL_URL);
  const extra = (env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((o) => normalizeOrigin(o))
    .filter((o): o is string => o !== null);
  const devOrigins = isProduction ? [] : ['http://localhost:5173', 'http://127.0.0.1:5173'];
  const allowedOrigins = [...new Set([...(publicOrigin ? [publicOrigin] : []), ...extra, ...devOrigins])];

  let frontendDist: string | null = null;
  if (env.FRONTEND_DIST) {
    frontendDist = path.resolve(env.FRONTEND_DIST);
  } else {
    const root = findRepoRoot();
    if (root) frontendDist = path.join(root, 'frontend', 'dist');
  }
  if (frontendDist && !existsSync(path.join(frontendDist, 'index.html'))) frontendDist = null;

  return {
    nodeEnv,
    isProduction,
    host: env.HOST ?? '0.0.0.0',
    port: int(env.PORT, 3000, 1, 65535),
    demoMode: bool(env.DEMO_MODE, true),
    sessionSecret,
    sessionSecretGenerated,
    publicOrigin,
    allowedOrigins,
    cookieSecure: bool(env.COOKIE_SECURE, isProduction),
    sessionIdleMinutes: int(env.SESSION_IDLE_MINUTES, 60, 1, 24 * 60),
    sessionMaxHours: int(env.SESSION_MAX_HOURS, 8, 1, 72),
    maxSessions: int(env.MAX_SESSIONS, 300, 1, 5000),
    frontendDist,
    logRequests: bool(env.LOG_REQUESTS, nodeEnv !== 'test'),
    loginRateLimit: {
      max: int(env.LOGIN_RATE_LIMIT, 30, 1, 10_000),
      windowMs: 15 * 60 * 1000,
    },
  };
}
