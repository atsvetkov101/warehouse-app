import { describe, expect, it } from 'vitest';
import {
  V1Snapshot,
  V2State,
  assertMigrationValid,
  parseSnapshot,
  serializeSnapshot,
  verifyMigration,
} from './migration-verify';

function makeSnapshot(overrides: Partial<V1Snapshot> = {}): V1Snapshot {
  return {
    counts: { products: 2, categories: 1, operations: 3 },
    idempotencyKeys: ['k1', 'k2', 'k3'],
    stockCountByProduct: new Map([
      ['p1', 10],
      ['p2', 5],
    ]),
    initialStockByProduct: new Map([
      ['p1', 4],
      ['p2', 0],
    ]),
    ...overrides,
  };
}

function makeState(overrides: Partial<V2State> = {}): V2State {
  return {
    counts: { products: 2, categories: 1, operations: 3 },
    idempotencyKeys: ['k1', 'k2', 'k3'],
    stockTotalByProduct: new Map([
      ['p1', 10],
      ['p2', 5],
    ]),
    initialStockByProduct: new Map([
      ['p1', 4],
      ['p2', 0],
    ]),
    operationsWithoutWarehouse: 0,
    operationsOnOtherWarehouse: 0,
    defaultWarehouseId: 'w-main',
    ...overrides,
  };
}

const codes = (snapshot: V1Snapshot, state: V2State): string[] =>
  verifyMigration(snapshot, state).map((item) => item.code);

describe('verifyMigration', () => {
  it('не находит расхождений, когда данные согласованы', () => {
    expect(verifyMigration(makeSnapshot(), makeState())).toEqual([]);
  });

  it('обнаруживает изменение количества товаров', () => {
    const state = makeState({ counts: { products: 1, categories: 1, operations: 3 } });
    expect(codes(makeSnapshot(), state)).toContain('count_products');
  });

  it('обнаруживает изменение количества операций', () => {
    const state = makeState({ counts: { products: 2, categories: 1, operations: 4 } });
    expect(codes(makeSnapshot(), state)).toContain('count_operations');
  });

  it('обнаруживает потерю idempotency_key', () => {
    const state = makeState({ idempotencyKeys: ['k1', 'k2'] });
    expect(codes(makeSnapshot(), state)).toContain('idempotency_keys');
  });

  it('обнаруживает лишний idempotency_key', () => {
    const state = makeState({ idempotencyKeys: ['k1', 'k2', 'k3', 'k4'] });
    expect(codes(makeSnapshot(), state)).toContain('idempotency_keys');
  });

  it('обнаруживает расхождение суммарного остатка', () => {
    const state = makeState({
      stockTotalByProduct: new Map([
        ['p1', 9],
        ['p2', 5],
      ]),
    });
    expect(codes(makeSnapshot(), state)).toContain('stock_total:p1');
  });

  it('обнаруживает расхождение начального остатка', () => {
    const state = makeState({
      initialStockByProduct: new Map([
        ['p1', 3],
        ['p2', 0],
      ]),
    });
    expect(codes(makeSnapshot(), state)).toContain('initial_stock:p1');
  });

  it('обнаруживает операции без склада', () => {
    const state = makeState({ operationsWithoutWarehouse: 2 });
    expect(codes(makeSnapshot(), state)).toContain('operations_warehouse_null');
  });

  it('обнаруживает операции не на складе по умолчанию', () => {
    const state = makeState({ operationsOnOtherWarehouse: 1 });
    expect(codes(makeSnapshot(), state)).toContain('operations_foreign_warehouse');
  });

  it('обнаруживает отсутствие склада по умолчанию', () => {
    const state = makeState({ defaultWarehouseId: null });
    expect(codes(makeSnapshot(), state)).toContain('default_warehouse_missing');
  });
});

describe('assertMigrationValid', () => {
  it('не бросает исключение при согласованных данных', () => {
    expect(() => assertMigrationValid(makeSnapshot(), makeState())).not.toThrow();
  });

  it('бросает исключение с деталями при расхождении', () => {
    const state = makeState({
      stockTotalByProduct: new Map([
        ['p1', 999],
        ['p2', 5],
      ]),
    });
    expect(() => assertMigrationValid(makeSnapshot(), state)).toThrow(/stock_total:p1/);
  });
});

describe('serializeSnapshot / parseSnapshot', () => {
  it('сохраняет снапшот при сериализации и разборе', () => {
    const snapshot = makeSnapshot();
    const restored = parseSnapshot(serializeSnapshot(snapshot));

    expect(restored.counts).toEqual(snapshot.counts);
    expect(restored.idempotencyKeys).toEqual(snapshot.idempotencyKeys);
    expect([...restored.stockCountByProduct.entries()]).toEqual([
      ...snapshot.stockCountByProduct.entries(),
    ]);
    expect([...restored.initialStockByProduct.entries()]).toEqual([
      ...snapshot.initialStockByProduct.entries(),
    ]);
    expect(verifyMigration(restored, makeState())).toEqual([]);
  });

  it('бросает исключение на некорректном снапшоте', () => {
    expect(() => parseSnapshot('"not-an-object"')).toThrow(/снапшот/);
  });
});
