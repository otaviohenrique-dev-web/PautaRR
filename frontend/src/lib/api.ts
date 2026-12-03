/**
 * Cliente da API (/api, mesma origem). Envia cookies de sessão, fala JSON
 * e transforma respostas de erro em ApiError com código estável.
 */
import type { ApiErrorBody } from '@shared/api-types';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Falha de rede: o servidor não respondeu (sem conexão, serviço reiniciando…). */
export class NetworkError extends Error {
  constructor() {
    super('Sem resposta do servidor. Verifique a conexão e tente novamente.');
    this.name = 'NetworkError';
  }
}

type ExpiredHandler = (error: ApiError) => void;
let onSessionExpired: ExpiredHandler | null = null;

/** Chamado quando uma rota privada responde 401 (sessão terminou). */
export function setSessionExpiredHandler(handler: ExpiredHandler | null): void {
  onSessionExpired = handler;
}

const PUBLIC_PATHS = new Set(['/auth/login', '/auth/sessao', '/auth/logout', '/config']);

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
}

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, signal } = options;
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? { Accept: 'application/json' } : { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: body === undefined ? null : JSON.stringify(body),
      ...(signal ? { signal } : {}),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new NetworkError();
  }

  if (response.status === 204) return undefined as T;

  let data: unknown = null;
  const text = await response.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const err = (data as Partial<ApiErrorBody> | null)?.error;
    const apiError = new ApiError(
      response.status,
      err?.code ?? 'http_error',
      err?.message ?? `O servidor respondeu com erro ${response.status}.`,
      err?.details,
    );
    if (response.status === 401 && !PUBLIC_PATHS.has(path)) onSessionExpired?.(apiError);
    throw apiError;
  }
  return data as T;
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError || error instanceof NetworkError) return error.message;
  return 'Algo deu errado. Tente novamente.';
}
