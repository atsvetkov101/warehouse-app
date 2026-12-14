import type { z } from 'zod';
import type { ApiError } from '../types/api';
import { apiErrorSchema } from '../types/api.schemas';
import { getAccessToken, notifyUnauthorized, refreshAccessToken } from './auth-bridge';

export class ApiErrorClass extends Error {
  constructor(
    public readonly status: number,
    public readonly body: ApiError,
  ) {
    super(body.message);
    this.name = 'ApiErrorClass';
  }
}

type FetchOptions<S extends z.ZodTypeAny> = {
  method?: string;
  body?: unknown;
  idempotencyKey?: string;
  signal?: AbortSignal;
  /** Схема валидации ответа (граница: внешние данные → типизированный домен). */
  schema: S;
  /** Не пытаться обновлять access-токен при 401 (для самого /auth/refresh). */
  skipAuthRefresh?: boolean;
};

async function send<S extends z.ZodTypeAny>(
  path: string,
  opts: FetchOptions<S>,
  token: string | null,
): Promise<Response> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (opts.idempotencyKey) headers['Idempotency-Key'] = opts.idempotencyKey;

  const init: RequestInit = { method: opts.method ?? 'GET', headers };
  if (opts.body !== undefined) init.body = JSON.stringify(opts.body);
  if (opts.signal) init.signal = opts.signal;

  return fetch(`/api${path}`, init);
}

/** Нормализует тело ошибки из specs/02-api.md; при несоответствии — fallback. */
export async function parseErrorResponse(
  res: Response,
  idempotencyKey?: string,
): Promise<ApiError> {
  let raw: unknown;
  try {
    raw = await res.json();
  } catch {
    raw = undefined;
  }
  const parsed = apiErrorSchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  return {
    error: 'internal_error',
    message: res.statusText || 'Неизвестная ошибка',
    ...(idempotencyKey ? { idempotencyKey } : {}),
    timestamp: new Date().toISOString(),
  };
}

export async function apiFetch<S extends z.ZodTypeAny>(
  path: string,
  opts: FetchOptions<S>,
): Promise<z.infer<S>> {
  let res = await send(path, opts, getAccessToken());

  if (res.status === 401 && !opts.skipAuthRefresh) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      res = await send(path, opts, getAccessToken());
    } else {
      notifyUnauthorized();
    }
  }

  if (!res.ok) {
    throw new ApiErrorClass(res.status, await parseErrorResponse(res, opts.idempotencyKey));
  }

  if (res.status === 204) {
    return opts.schema.parse(undefined);
  }

  const json: unknown = await res.json();
  const parsed = opts.schema.safeParse(json);
  if (!parsed.success) {
    throw new ApiErrorClass(500, {
      error: 'invalid_response',
      message: 'Некорректный ответ сервера',
      timestamp: new Date().toISOString(),
    });
  }
  return parsed.data;
}
