import { HttpStatus } from '@nestjs/common';
import { ValidationError } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { validationExceptionFactory } from './validation-exception.factory';

function makeError(property: string, message: string): ValidationError {
  const error = new ValidationError();
  error.property = property;
  error.constraints = { invalid: message };
  return error;
}

describe('validationExceptionFactory', () => {
  it('возвращает 422 validation_failed с первым сообщением', () => {
    const exception = validationExceptionFactory([makeError('quantity', 'quantity слишком мало')]);
    expect(exception.getStatus()).toBe(HttpStatus.UNPROCESSABLE_ENTITY);

    const body = exception.getResponse() as {
      error: string;
      message: string;
      details?: { fields?: string[] };
    };
    expect(body.error).toBe('validation_failed');
    expect(body.message).toBe('quantity слишком мало');
    expect(body.details?.fields).toContain('quantity слишком мало');
  });

  it('собирает сообщения из вложенных ошибок', () => {
    const parent = new ValidationError();
    parent.property = 'dto';
    parent.children = [makeError('name', 'name обязательно')];
    const exception = validationExceptionFactory([parent]);
    const body = exception.getResponse() as { details?: { fields?: string[] } };
    expect(body.details?.fields).toContain('name обязательно');
  });
});
