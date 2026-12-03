import type { NextFunction, Request, Response } from 'express';
import type { ApiErrorBody } from '../../../shared/src/api-types.js';
import { DomainError } from '../domain/errors.js';

export function sendError(res: Response, status: number, code: string, message: string, details?: unknown): void {
  const body: ApiErrorBody = { error: { code, message, ...(details === undefined ? {} : { details }) } };
  res.status(status).json(body);
}

/** Rotas /api desconhecidas: sempre JSON 404 (nunca a página da aplicação). */
export function apiNotFound(req: Request, res: Response): void {
  sendError(res, 404, 'not_found', `Rota da API não encontrada: ${req.method} ${req.path}`);
}

export function errorHandler(logErrors: boolean) {
  return (err: unknown, req: Request, res: Response, next: NextFunction): void => {
    if (res.headersSent) return next(err);
    if (err instanceof DomainError) {
      sendError(res, err.status, err.code, err.message, err.details);
      return;
    }
    const e = err as { type?: string; status?: number } | undefined;
    if (e?.type === 'entity.parse.failed') {
      sendError(res, 400, 'invalid_json', 'O corpo da requisição não é um JSON válido.');
      return;
    }
    if (e?.type === 'entity.too.large') {
      sendError(res, 413, 'payload_too_large', 'Requisição grande demais.');
      return;
    }
    if (logErrors) {
      // Nunca registra corpo da requisição (pode conter senha).
      console.error(`[erro] ${req.method} ${req.path}`, err instanceof Error ? err.stack : err);
    }
    sendError(res, 500, 'internal_error', 'Erro inesperado no servidor. Tente novamente.');
  };
}
