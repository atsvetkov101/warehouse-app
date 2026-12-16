import { QueryTypes } from 'sequelize';
import type { Sequelize } from 'sequelize-typescript';

/**
 * Механизм проверки миграции данных v1→v2.
 *
 * Сценарий: снять снапшот агрегатов схемы v1 → применить миграции v2
 * (авто-миграция при старте) → сверить инварианты (см. `specs/v2/05-nfr.md`, T7).
 * Любое расхождение возвращается как `MigrationDiscrepancy`; `assertMigrationValid`
 * бросает исключение, что даёт ненулевой код завершения в CI.
 */

const TABLE_NAMES = ['products', 'categories', 'operations'] as const;

/** Количество записей в ключевых таблицах. */
export type TableCounts = {
  readonly products: number;
  readonly categories: number;
  readonly operations: number;
};

/** Снапшот агрегатов данных v1 (снимается до применения миграций v2). */
export type V1Snapshot = {
  readonly counts: TableCounts;
  /** Отсортированные `operations.idempotency_key`. */
  readonly idempotencyKeys: readonly string[];
  /** `product.id` → `products.stock_count`. */
  readonly stockCountByProduct: ReadonlyMap<string, number>;
  /** `product.id` → `products.initial_stock`. */
  readonly initialStockByProduct: ReadonlyMap<string, number>;
};

/** Агрегаты данных v2 (снимаются после применения миграций). */
export type V2State = {
  readonly counts: TableCounts;
  readonly idempotencyKeys: readonly string[];
  /** `product.id` → `Σ stocks.quantity` по всем складам. */
  readonly stockTotalByProduct: ReadonlyMap<string, number>;
  /** `product.id` → `stocks.initial_quantity` на складе по умолчанию. */
  readonly initialStockByProduct: ReadonlyMap<string, number>;
  /** Количество операций без `warehouse_id`. */
  readonly operationsWithoutWarehouse: number;
  /** Количество операций, указывающих не на склад по умолчанию. */
  readonly operationsOnOtherWarehouse: number;
  /** id склада по умолчанию (`code = MAIN`) либо `null`. */
  readonly defaultWarehouseId: string | null;
};

/** Одно расхождение инвариантов миграции. */
export type MigrationDiscrepancy = {
  readonly code: string;
  readonly message: string;
};

/** Опции снятия агрегатов v2. */
export type CaptureV2Options = {
  /** Код склада по умолчанию. По умолчанию — `MAIN`. */
  readonly defaultWarehouseCode?: string;
};

type CountRow = { products: number; categories: number; operations: number };
type KeyRow = { idempotency_key: string };
type ProductRow = { id: string; stock_count: number; initial_stock: number };
type StockTotalRow = { product_id: string; total: number };
type InitialStockRow = { product_id: string; initial_quantity: number };
type IdRow = { id: string };
type CountOneRow = { count: number };

function toCounts(row: CountRow | undefined): TableCounts {
  return {
    products: Number(row?.products ?? 0),
    categories: Number(row?.categories ?? 0),
    operations: Number(row?.operations ?? 0),
  };
}

async function readCounts(sequelize: Sequelize): Promise<TableCounts> {
  const [row] = await sequelize.query<CountRow>(
    `SELECT
       (SELECT count(*) FROM "products")::int AS "products",
       (SELECT count(*) FROM "categories")::int AS "categories",
       (SELECT count(*) FROM "operations")::int AS "operations"`,
    { type: QueryTypes.SELECT },
  );
  return toCounts(row);
}

async function readIdempotencyKeys(sequelize: Sequelize): Promise<string[]> {
  const rows = await sequelize.query<KeyRow>(
    `SELECT "idempotency_key" FROM "operations" ORDER BY "idempotency_key"`,
    { type: QueryTypes.SELECT },
  );
  return rows.map((row) => row.idempotency_key);
}

/** Снимает снапшот агрегатов схемы v1. */
export async function captureV1Snapshot(sequelize: Sequelize): Promise<V1Snapshot> {
  const [counts, idempotencyKeys, products] = await Promise.all([
    readCounts(sequelize),
    readIdempotencyKeys(sequelize),
    sequelize.query<ProductRow>(`SELECT "id", "stock_count", "initial_stock" FROM "products"`, {
      type: QueryTypes.SELECT,
    }),
  ]);

  return {
    counts,
    idempotencyKeys,
    stockCountByProduct: new Map(products.map((row) => [row.id, row.stock_count])),
    initialStockByProduct: new Map(products.map((row) => [row.id, row.initial_stock])),
  };
}

/** Снимает агрегаты схемы v2. */
export async function captureV2State(
  sequelize: Sequelize,
  options: CaptureV2Options = {},
): Promise<V2State> {
  const defaultWarehouseCode = options.defaultWarehouseCode ?? 'MAIN';

  const [counts, idempotencyKeys, totals, warehouseRows, withoutWarehouse] = await Promise.all([
    readCounts(sequelize),
    readIdempotencyKeys(sequelize),
    sequelize.query<StockTotalRow>(
      `SELECT "product_id", SUM("quantity")::int AS "total" FROM "stocks" GROUP BY "product_id"`,
      { type: QueryTypes.SELECT },
    ),
    sequelize.query<IdRow>(`SELECT "id" FROM "warehouses" WHERE "code" = :code LIMIT 1`, {
      type: QueryTypes.SELECT,
      replacements: { code: defaultWarehouseCode },
    }),
    sequelize.query<CountOneRow>(
      `SELECT count(*)::int AS "count" FROM "operations" WHERE "warehouse_id" IS NULL`,
      { type: QueryTypes.SELECT },
    ),
  ]);

  const defaultWarehouseId = warehouseRows[0]?.id ?? null;

  const initialRows = defaultWarehouseId
    ? await sequelize.query<InitialStockRow>(
        `SELECT "product_id", "initial_quantity" FROM "stocks" WHERE "warehouse_id" = :warehouseId`,
        { type: QueryTypes.SELECT, replacements: { warehouseId: defaultWarehouseId } },
      )
    : [];

  let operationsOnOtherWarehouse = 0;
  if (defaultWarehouseId) {
    const [other] = await sequelize.query<CountOneRow>(
      `SELECT count(*)::int AS "count" FROM "operations"
       WHERE "warehouse_id" IS NOT NULL AND "warehouse_id" <> :warehouseId`,
      { type: QueryTypes.SELECT, replacements: { warehouseId: defaultWarehouseId } },
    );
    operationsOnOtherWarehouse = Number(other?.count ?? 0);
  }

  return {
    counts,
    idempotencyKeys,
    stockTotalByProduct: new Map(totals.map((row) => [row.product_id, row.total])),
    initialStockByProduct: new Map(
      initialRows.map((row) => [row.product_id, row.initial_quantity]),
    ),
    operationsWithoutWarehouse: Number(withoutWarehouse[0]?.count ?? 0),
    operationsOnOtherWarehouse,
    defaultWarehouseId,
  };
}

function diffIdempotencyKeys(
  before: readonly string[],
  after: readonly string[],
): MigrationDiscrepancy[] {
  const afterSet = new Set(after);
  const beforeSet = new Set(before);
  const missing = before.filter((key) => !afterSet.has(key));
  const added = after.filter((key) => !beforeSet.has(key));
  if (missing.length === 0 && added.length === 0) {
    return [];
  }
  return [
    {
      code: 'idempotency_keys',
      message: `Множество operations.idempotency_key изменилось (потеряно: ${missing.length}, добавлено: ${added.length})`,
    },
  ];
}

function diffNumericMaps(
  code: string,
  before: ReadonlyMap<string, number>,
  after: ReadonlyMap<string, number>,
  beforeLabel: string,
  afterLabel: string,
): MigrationDiscrepancy[] {
  const discrepancies: MigrationDiscrepancy[] = [];
  const productIds = new Set<string>([...before.keys(), ...after.keys()]);
  for (const productId of productIds) {
    const beforeValue = before.get(productId) ?? 0;
    const afterValue = after.get(productId) ?? 0;
    if (beforeValue !== afterValue) {
      discrepancies.push({
        code: `${code}:${productId}`,
        message: `Товар ${productId}: ${beforeLabel} = ${beforeValue}, ${afterLabel} = ${afterValue}`,
      });
    }
  }
  return discrepancies;
}

/**
 * Сверяет снапшот v1 и состояние v2 по всем инвариантам миграции.
 * Возвращает список расхождений (пустой — миграция корректна).
 */
export function verifyMigration(snapshot: V1Snapshot, state: V2State): MigrationDiscrepancy[] {
  const discrepancies: MigrationDiscrepancy[] = [];

  for (const table of TABLE_NAMES) {
    const before = snapshot.counts[table];
    const after = state.counts[table];
    if (before !== after) {
      discrepancies.push({
        code: `count_${table}`,
        message: `Число записей в "${table}" изменилось: было ${before}, стало ${after}`,
      });
    }
  }

  discrepancies.push(...diffIdempotencyKeys(snapshot.idempotencyKeys, state.idempotencyKeys));

  discrepancies.push(
    ...diffNumericMaps(
      'stock_total',
      snapshot.stockCountByProduct,
      state.stockTotalByProduct,
      'products.stock_count (v1)',
      'Σ stocks.quantity (v2)',
    ),
  );

  discrepancies.push(
    ...diffNumericMaps(
      'initial_stock',
      snapshot.initialStockByProduct,
      state.initialStockByProduct,
      'products.initial_stock (v1)',
      'stocks.initial_quantity (v2)',
    ),
  );

  if (state.defaultWarehouseId === null) {
    discrepancies.push({
      code: 'default_warehouse_missing',
      message: 'Склад по умолчанию (code = MAIN) не найден после миграции',
    });
  } else if (state.operationsOnOtherWarehouse > 0) {
    discrepancies.push({
      code: 'operations_foreign_warehouse',
      message: `${state.operationsOnOtherWarehouse} операций указывают не на склад по умолчанию`,
    });
  }

  if (state.operationsWithoutWarehouse > 0) {
    discrepancies.push({
      code: 'operations_warehouse_null',
      message: `${state.operationsWithoutWarehouse} операций без warehouse_id`,
    });
  }

  return discrepancies;
}

/**
 * Проверяет миграцию и бросает исключение при любом расхождении.
 * Исключение приводит к ненулевому коду завершения (пригодно для CI).
 */
export function assertMigrationValid(snapshot: V1Snapshot, state: V2State): void {
  const discrepancies = verifyMigration(snapshot, state);
  if (discrepancies.length === 0) {
    return;
  }
  const details = discrepancies.map((item) => `- [${item.code}] ${item.message}`).join('\n');
  throw new Error(
    `Проверка миграции v1→v2 не пройдена (${discrepancies.length} расхождений):\n${details}`,
  );
}

/** Сериализованное представление снапшота (для сохранения артефакта/`pg_dump`-альтернативы). */
type SerializedV1Snapshot = {
  counts: TableCounts;
  idempotencyKeys: string[];
  stockCountByProduct: Record<string, number>;
  initialStockByProduct: Record<string, number>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function toNumberRecord(value: unknown): Record<string, number> {
  if (!isRecord(value)) {
    return {};
  }
  const result: Record<string, number> = {};
  for (const [key, entry] of Object.entries(value)) {
    result[key] = Number(entry);
  }
  return result;
}

function readCountsFromUnknown(value: Record<string, unknown>): TableCounts {
  return {
    products: Number(value.products ?? 0),
    categories: Number(value.categories ?? 0),
    operations: Number(value.operations ?? 0),
  };
}

/** Сохраняет снапшот агрегатов v1 как JSON. */
export function serializeSnapshot(snapshot: V1Snapshot): string {
  const serializable: SerializedV1Snapshot = {
    counts: snapshot.counts,
    idempotencyKeys: [...snapshot.idempotencyKeys],
    stockCountByProduct: Object.fromEntries(snapshot.stockCountByProduct),
    initialStockByProduct: Object.fromEntries(snapshot.initialStockByProduct),
  };
  return JSON.stringify(serializable, null, 2);
}

/** Восстанавливает снапшот агрегатов v1 из JSON. */
export function parseSnapshot(json: string): V1Snapshot {
  const parsed: unknown = JSON.parse(json);
  if (!isRecord(parsed) || !isRecord(parsed.counts)) {
    throw new Error('Некорректный снапшот миграции: ожидается объект с полем counts');
  }
  const idempotencyKeys = Array.isArray(parsed.idempotencyKeys)
    ? parsed.idempotencyKeys.map((key) => String(key))
    : [];

  return {
    counts: readCountsFromUnknown(parsed.counts),
    idempotencyKeys,
    stockCountByProduct: new Map(Object.entries(toNumberRecord(parsed.stockCountByProduct))),
    initialStockByProduct: new Map(Object.entries(toNumberRecord(parsed.initialStockByProduct))),
  };
}
