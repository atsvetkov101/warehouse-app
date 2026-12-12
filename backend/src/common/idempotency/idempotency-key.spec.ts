import { randomUUID } from 'crypto';
import { describe, expect, it } from 'vitest';
import { requireIdempotencyKey } from './idempotency-key';

describe('requireIdempotencyKey', () => {
  it('возвращает валидный UUID без изменений', () => {
    const key = randomUUID();
    expect(requireIdempotencyKey(key)).toBe(key);
  });

  it('бросает 422 при отсутствии ключа', () => {
    expect(() => requireIdempotencyKey(undefined)).toThrowError();
  });

  it('бросает 422 при невалидном ключе', () => {
    expect(() => requireIdempotencyKey('not-a-uuid')).toThrowError();
  });
});
