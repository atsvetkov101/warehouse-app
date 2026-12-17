import { describe, expect, it } from 'vitest';
import { computeStockDelta, computeTransferDeltas } from './stock-delta';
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

  it('перемещение уменьшает остаток склада-источника', () => {
    expect(computeStockDelta(OperationType.Transfer, 4)).toBe(-4);
  });
});

describe('computeTransferDeltas', () => {
  it('источник уменьшается, получатель увеличивается на одно количество', () => {
    expect(computeTransferDeltas(7)).toEqual({ source: -7, target: 7 });
  });

  it('сохраняет суммарное количество (сумма дельт = 0)', () => {
    const deltas = computeTransferDeltas(12);
    expect(deltas.source + deltas.target).toBe(0);
  });
});
