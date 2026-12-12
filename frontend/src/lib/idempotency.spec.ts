import { describe, expect, it } from 'vitest';
import { makeIdempotencyKey, resetIdempotencyKey } from './idempotency';

describe('idempotency', () => {
  it('генерирует уникальный UUID v4', () => {
    const a = makeIdempotencyKey();
    const b = makeIdempotencyKey();
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    expect(a).not.toBe(b);
  });

  it('сброс возвращает новый ключ, отличный от предыдущего', () => {
    const prev = makeIdempotencyKey();
    const next = resetIdempotencyKey(prev);
    expect(next).not.toBe(prev);
  });
});
