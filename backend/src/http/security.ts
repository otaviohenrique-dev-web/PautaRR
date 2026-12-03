import type { NextFunction, Request, Response } from 'express';
import type { AppConfig } from '../config.js';
import { normalizeOrigin } from '../config.js';
import { sendError } from './errors.js';

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** Cabeçalhos de segurança aplicados a todas as respostas. */
export function securityHeaders(config: AppConfig) {
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
  return (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Content-Security-Policy', csp);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    // Demonstração: não deve aparecer em buscadores.
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    if (config.isProduction && config.cookieSecure) {
      res.setHeader('Strict-Transport-Security', 'max-age=15552000');
    }
    next();
  };
}

function requestOrigin(req: Request): string | null {
  const host = req.get('host');
  return host ? normalizeOrigin(`${req.protocol}://${host}`) : null;
}

/**
 * Validação de origem nas escritas (proteção contra CSRF): POST/PUT/PATCH/DELETE
 * só são aceitos quando o cabeçalho Origin (ou, na falta dele, o Referer)
 * corresponde à própria aplicação ou a uma origem configurada.
 */
export function requireSameOrigin(config: AppConfig) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!UNSAFE_METHODS.has(req.method)) return next();
    const origin = normalizeOrigin(req.get('origin')) ?? normalizeOrigin(req.get('referer'));
    const allowed = new Set(config.allowedOrigins);
    const own = requestOrigin(req);
    if (own) allowed.add(own);
    if (!origin || !allowed.has(origin)) {
      return sendError(res, 403, 'origin_not_allowed', 'Requisição recusada: origem não autorizada.');
    }
    next();
  };
}

/** Escritas com corpo precisam ser JSON (formulários de outros sites não conseguem enviar JSON). */
export function requireJsonBody(req: Request, res: Response, next: NextFunction) {
  if (!UNSAFE_METHODS.has(req.method)) return next();
  const length = Number(req.get('content-length') ?? '0');
  const chunked = (req.get('transfer-encoding') ?? '').includes('chunked');
  if ((length > 0 || chunked) && !req.is('application/json')) {
    return sendError(res, 415, 'unsupported_media_type', 'Envie os dados em JSON (Content-Type: application/json).');
  }
  next();
}

/** Limite simples por IP, em memória (suficiente para uma instância de demonstração). */
export function createRateLimiter(options: { max: number; windowMs: number; now?: () => number }) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  const now = options.now ?? Date.now;
  return (req: Request, res: Response, next: NextFunction) => {
    const key = req.ip ?? 'desconhecido';
    const t = now();
    if (hits.size > 10_000) {
      for (const [k, v] of hits) if (v.resetAt <= t) hits.delete(k);
    }
    const entry = hits.get(key);
    if (!entry || entry.resetAt <= t) {
      hits.set(key, { count: 1, resetAt: t + options.windowMs });
      return next();
    }
    entry.count += 1;
    if (entry.count > options.max) {
      res.setHeader('Retry-After', String(Math.ceil((entry.resetAt - t) / 1000)));
      return sendError(res, 429, 'too_many_attempts', 'Muitas tentativas de entrada. Aguarde alguns minutos e tente de novo.');
    }
    next();
  };
}
