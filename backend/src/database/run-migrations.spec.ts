import { describe, expect, it } from 'vitest';
import { isFreshDatabase } from './run-migrations';

describe('isFreshDatabase', () => {
  it('считает БД чистой, когда пользовательских данных нет', () => {
    expect(isFreshDatabase({ users: 0, categories: 0, products: 0, operations: 0 })).toBe(true);
  });

  it('считает БД непустой при наличии пользователей', () => {
    expect(isFreshDatabase({ users: 1, categories: 0, products: 0, operations: 0 })).toBe(false);
  });

  it('считает БД непустой при наличии категорий', () => {
    expect(isFreshDatabase({ users: 0, categories: 1, products: 0, operations: 0 })).toBe(false);
  });

  it('считает БД непустой при наличии товаров', () => {
    expect(isFreshDatabase({ users: 0, categories: 0, products: 1, operations: 0 })).toBe(false);
  });

  it('считает БД непустой при наличии операций', () => {
    expect(isFreshDatabase({ users: 0, categories: 0, products: 0, operations: 1 })).toBe(false);
  });
});
