/**
 * Идемпотентность: генерация и сброс ключа на форму (specs/03-frontend.md).
 */

export function makeIdempotencyKey(): string {
  return crypto.randomUUID();
}

export function resetIdempotencyKey(_prev: string): string {
  return makeIdempotencyKey();
}
