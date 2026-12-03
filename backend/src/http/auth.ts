/**
 * Autenticação da demonstração.
 *
 * - Conta PÚBLICA de exemplo (qualquer visitante pode usar). Não é segredo.
 * - SESSION_SECRET (só no servidor) assina o cookie de sessão.
 * - Cookie HttpOnly, SameSite=Lax, Secure em produção, com expiração.
 */
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import type { PublicConfigDTO, SessionDTO, UserDTO } from '../../../shared/src/api-types.js';
import { DEMO_RULES } from '../../../shared/src/rules.js';
import type { AppConfig } from '../config.js';
import { CURRENT_TERM, PRODUCT_NAME, SCHOOL_NAME, SCHOOL_YEAR } from '../data/catalog.js';
import type { Session, SessionStore } from '../domain/store.js';
import { createRateLimiter } from './security.js';
import { sendError } from './errors.js';

/** Conta pública exclusiva de exemplo, documentada no README e na tela de entrada. */
export const DEMO_ACCOUNT = Object.freeze({
  email: 'direcao@pautarr.example',
  password: 'PautaRR-Demo26!',
});

const DEMO_USER: UserDTO = { name: 'Direção (demonstração)', email: DEMO_ACCOUNT.email, role: 'direcao-demo' };

export const SESSION_COOKIE = 'pautarr_sid';

type SessionLookup = { session: Session } | { session: null; hadCookie: boolean };

function digest(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(digest(a), digest(b));
}

export function signSessionId(id: string, secret: string): string {
  const sig = createHmac('sha256', secret).update(id).digest('base64url');
  return `${id}.${sig}`;
}

export function verifySignedId(value: string, secret: string): string | null {
  const dot = value.lastIndexOf('.');
  if (dot <= 0) return null;
  const id = value.slice(0, dot);
  const expected = signSessionId(id, secret);
  return safeEqual(expected, value) ? id : null;
}

export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    const name = part.slice(0, eq).trim();
    const raw = part.slice(eq + 1).trim();
    if (!name || name in out) continue;
    try {
      out[name] = decodeURIComponent(raw);
    } catch {
      out[name] = raw;
    }
  }
  return out;
}

function cookieAttributes(config: AppConfig, maxAgeSeconds: number): string {
  const attrs = ['Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAgeSeconds}`];
  if (config.cookieSecure) attrs.push('Secure');
  return attrs.join('; ');
}

function setSessionCookie(res: Response, config: AppConfig, session: Session): void {
  const maxAge = Math.max(1, Math.floor((session.expiresAt - Date.now()) / 1000));
  res.append('Set-Cookie', `${SESSION_COOKIE}=${signSessionId(session.id, config.sessionSecret)}; ${cookieAttributes(config, maxAge)}`);
}

function clearSessionCookie(res: Response, config: AppConfig): void {
  res.append('Set-Cookie', `${SESSION_COOKIE}=; ${cookieAttributes(config, 0)}`);
}

function lookupSession(req: Request, store: SessionStore, config: AppConfig): SessionLookup {
  const raw = parseCookies(req.get('cookie'))[SESSION_COOKIE];
  if (!raw) return { session: null, hadCookie: false };
  const id = verifySignedId(raw, config.sessionSecret);
  const session = id ? store.touch(id) : undefined;
  return session ? { session } : { session: null, hadCookie: true };
}

export function sessionDTO(store: SessionStore, session: Session): SessionDTO {
  return {
    user: DEMO_USER,
    idleExpiresAt: new Date(store.idleExpiresAt(session)).toISOString(),
    expiresAt: new Date(session.expiresAt).toISOString(),
    idleMinutes: Math.round(store.idleMs / 60_000),
  };
}

export function publicConfig(config: AppConfig): PublicConfigDTO {
  return {
    demoMode: config.demoMode,
    demoAccount: config.demoMode ? { ...DEMO_ACCOUNT } : null,
    productName: PRODUCT_NAME,
    schoolName: SCHOOL_NAME,
    year: SCHOOL_YEAR,
    currentTerm: CURRENT_TERM,
    rules: DEMO_RULES,
    sessionIdleMinutes: config.sessionIdleMinutes,
  };
}

/** Protege rotas privadas. Disponibiliza a sessão em res.locals.session. */
export function requireSession(store: SessionStore, config: AppConfig) {
  return (req: Request, res: Response, next: NextFunction) => {
    const found = lookupSession(req, store, config);
    if (found.session) {
      res.locals.session = found.session;
      return next();
    }
    if (found.hadCookie) {
      clearSessionCookie(res, config);
      return sendError(
        res,
        401,
        'session_expired',
        'Sua sessão terminou. O que ainda não tinha sido confirmado não foi salvo. Entre novamente para continuar.',
      );
    }
    return sendError(res, 401, 'unauthenticated', 'Entre na demonstração para continuar.');
  };
}

export function authRouter(store: SessionStore, config: AppConfig): Router {
  const router = Router();
  const limiter = createRateLimiter(config.loginRateLimit);

  router.get('/config', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(publicConfig(config));
  });

  router.post('/auth/login', limiter, (req, res) => {
    if (!config.demoMode) {
      return sendError(res, 403, 'demo_disabled', 'O acesso de demonstração está desativado neste ambiente.');
    }
    const body = (req.body ?? {}) as { email?: unknown; password?: unknown };
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!email || !password) {
      return sendError(res, 400, 'missing_credentials', 'Preencha o e-mail e a senha.');
    }
    const emailOk = safeEqual(email, DEMO_ACCOUNT.email);
    const passwordOk = safeEqual(password, DEMO_ACCOUNT.password);
    if (!emailOk || !passwordOk) {
      return sendError(res, 401, 'invalid_credentials', 'E-mail ou senha incorretos. Confira os dados da conta de demonstração.');
    }
    const previous = lookupSession(req, store, config);
    if (previous.session) store.destroy(previous.session.id);
    const session = store.create();
    setSessionCookie(res, config, session);
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json(sessionDTO(store, session));
  });

  router.post('/auth/logout', (req, res) => {
    const found = lookupSession(req, store, config);
    if (found.session) store.destroy(found.session.id);
    clearSessionCookie(res, config);
    res.status(204).end();
  });

  router.get('/auth/sessao', requireSession(store, config), (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(sessionDTO(store, res.locals.session as Session));
  });

  return router;
}
