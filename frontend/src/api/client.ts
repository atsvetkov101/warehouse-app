import { ApiError } from '../types/api';

export class ApiErrorClass extends Error {
  constructor(
    public readonly status: number,
    public readonly body: ApiError,
  ) {
    super(body.message);
    this.name = 'ApiErrorClass';
  }
}

type FetchOptions = {
  method?: string;
  body?: unknown;
  idempotencyKey?: string;
};

/**
 * Каркасный HTTP-клиент: Bearer + нормализация ошибок.
 * Refresh на 401 — в следующей итерации.
 */
export async function apiFetch<T>(path: string, opts: FetchOptions = {}): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = (window as unknown as { __token?: string }).__token;
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (opts.idempotencyKey) headers['Idempotency-Key'] = opts.idempotencyKey;

  const init: RequestInit = {
    method: opts.method ?? 'GET',
    headers,
  };
  if (opts.body !== undefined) init.body = JSON.stringify(opts.body);

  const res = await fetch(`/api${path}`, init);

  if (!res.ok) {
    let body: ApiError;
    try {
      body = (await res.json()) as ApiError;
    } catch {
      body = {
        error: 'internal_error',
        message: res.statusText,
        timestamp: new Date().toISOString(),
      };
    }
    throw new ApiErrorClass(res.status, body);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}
