import { UnprocessableEntityException } from '@nestjs/common';
import { isUUID } from 'class-validator';

/**
 * Проверяет обязательный заголовок Idempotency-Key (C4).
 * @throws UnprocessableEntityException (422 validation_failed) если ключ отсутствует/не UUID.
 */
export function requireIdempotencyKey(value: string | undefined): string {
  if (!value || !isUUID(value)) {
    throw new UnprocessableEntityException({
      error: 'validation_failed',
      message: 'Заголовок Idempotency-Key обязателен и должен быть валидным UUID',
      details: { field: 'Idempotency-Key' },
    });
  }
  return value;
}
