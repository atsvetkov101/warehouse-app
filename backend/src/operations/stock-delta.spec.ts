import { describe, expect, it } from 'vitest';
import { computeStockDelta } from './stock-delta';
import { OperationType } from './operation-type';

describe('computeStockDelta', () => {
  it('выдача уменьшает остаток', () => {
    expect(computeStockDelta(OperationType.Issue, 5)).toBe(-5);
  });

  it('возврат увеличивает остаток', () => {
    expect(computeStockDelta(OperationType.Return, 3)).toBe(3);
  });

  it('дозагрузка увеличивает остаток', () => {
    expect(computeStockDelta(OperationType.Restock, 10)).toBe(10);
  });
});
