import { describe, expect, it } from 'vitest';
import { jsonResponse } from '../test/http';
import { parseErrorResponse } from './client';

describe('parseErrorResponse', () => {
  it('возвращает разобранное тело ошибки из specs/02-api.md', async () => {
    const response = jsonResponse(409, {
      error: 'insufficient_stock',
      message: 'Недостаточно товара: доступно 0, запрошено 1',
      details: { available: 0, requested: 1 },
      timestamp: '2026-12-12T00:00:00Z',
    });

    const body = await parseErrorResponse(response);

    expect(body.error).toBe('insufficient_stock');
    expect(body.details).toEqual({ available: 0, requested: 1 });
  });

  it('возвращает fallback internal_error при невалидном теле', async () => {
    const response = jsonResponse(500, 'not-a-valid-error-body');

    const body = await parseErrorResponse(response);

    expect(body.error).toBe('internal_error');
    expect(body.timestamp).toBeTruthy();
  });
});
