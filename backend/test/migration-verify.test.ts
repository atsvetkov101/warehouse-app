import { randomUUID } from 'crypto';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  V1Snapshot,
  V2State,
  assertMigrationValid,
  captureV1Snapshot,
  captureV2State,
  parseSnapshot,
  serializeSnapshot,
  verifyMigration,
} from '../src/database/migration-verify';
import { runMigrations } from '../src/database/run-migrations';

/**
 * T7: миграция v1→v2 без потери данных.
 *
 * Сценарий воспроизводится на реальной PostgreSQL в отдельной временной БД:
 *  1. применяются только миграции схемы v1 (`001`–`005`);
 *  2. заливаются демо-данные v1 (каталог, журнал, денормализованные остатки);
 *  3. снимается снапшот агрегатов v1;
 *  4. запускаются миграции v2 (`006`–`010`) — миграция данных выполняется автоматически;
 *  5. агрегаты v1 и v2 сверяются (инварианты из `specs/v2/05-nfr.md`).
 *
 * Отдельная БД не конфликтует с остальными интеграционными тестами (`warehouse_test`).
 */

const TEST_URL =
  process.env.DATABASE_URL_TEST ?? 'postgres://postgres:postgres@localhost:5432/warehouse_test';

const MIGRATION_DB_NAME = 'warehouse_migration_test';
const V1_LAST_MIGRATION = '005-create-operations.ts';

const ADMIN_ROLE_ID = '11111111-1111-4111-8111-111111111111';
const EMPLOYEE_ROLE_ID = '22222222-2222-4222-8222-222222222222';
const ADMIN_USER_ID = 'b0000000-0000-4000-8000-000000000001';

function createSequelize(url: string, database: string): Sequelize {
  const parsed = new URL(url);
  return new Sequelize({
    dialect: 'postgres',
    host: parsed.hostname,
    port: Number(parsed.port) || 5432,
    username: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database,
    logging: false,
  });
}

let admin: Sequelize;
let sequelize: Sequelize;
let v1Snapshot: V1Snapshot;
let v2State: V2State;
let productIdWithStock: string;
let productIdZeroStock: string;

/** Демо-данные в схеме v1 (денормализованные остатки в products). */
async function seedV1Data(db: Sequelize): Promise<void> {
  await db.query(
    `INSERT INTO "roles" ("id", "name", "description") VALUES
       (:admin, 'admin', 'Администратор'),
       (:employee, 'employee', 'Сотрудник')`,
    { replacements: { admin: ADMIN_ROLE_ID, employee: EMPLOYEE_ROLE_ID } },
  );
  await db.query(
    `INSERT INTO "users" ("id", "username", "password_hash", "display_name", "role_id", "is_active")
     VALUES (:id, 'admin', 'hash', 'Администратор', :role, true)`,
    { replacements: { id: ADMIN_USER_ID, role: ADMIN_ROLE_ID } },
  );

  const categoryId = randomUUID();
  await db.query(
    `INSERT INTO "categories" ("id", "name", "description") VALUES (:id, 'Крепёж', NULL)`,
    { replacements: { id: categoryId } },
  );

  productIdWithStock = randomUUID();
  productIdZeroStock = randomUUID();
  await db.query(
    `INSERT INTO "products"
       ("id", "name", "sku", "category_id", "unit", "stock_count", "initial_stock", "is_active")
     VALUES
       (:id1, 'Винт', NULL, :categoryId, 'шт', 100, 40, true),
       (:id2, 'Гайка', NULL, :categoryId, 'шт', 0, 0, true)`,
    { replacements: { id1: productIdWithStock, id2: productIdZeroStock, categoryId } },
  );

  await db.query(
    `INSERT INTO "operations"
       ("id", "idempotency_key", "type", "product_id", "user_id", "recipient_name", "quantity", "comment")
     VALUES
       (:op1, :key1, 'issue', :productId, :userId, 'Иванов И.И.', 30, 'Заказ №1'),
       (:op2, :key2, 'return', :productId, :userId, 'Иванов И.И.', 5, NULL),
       (:op3, :key3, 'restock', :productId, :userId, 'Поставщик ООО «Метизы»', 50, NULL)`,
    {
      replacements: {
        op1: randomUUID(),
        op2: randomUUID(),
        op3: randomUUID(),
        key1: randomUUID(),
        key2: randomUUID(),
        key3: randomUUID(),
        productId: productIdWithStock,
        userId: ADMIN_USER_ID,
      },
    },
  );
}

async function readCount(
  db: Sequelize,
  sql: string,
  replacements: Record<string, unknown> = {},
): Promise<number> {
  const [row] = await db.query<{ count: number }>(sql, {
    type: QueryTypes.SELECT,
    replacements,
  });
  return Number(row?.count ?? 0);
}

async function mainWarehouseId(db: Sequelize): Promise<string | null> {
  const [row] = await db.query<{ id: string }>(
    `SELECT "id" FROM "warehouses" WHERE "code" = 'MAIN' LIMIT 1`,
    { type: QueryTypes.SELECT },
  );
  return row?.id ?? null;
}

beforeAll(async () => {
  admin = createSequelize(TEST_URL, 'postgres');
  await admin.authenticate();
  await admin.query(`DROP DATABASE IF EXISTS "${MIGRATION_DB_NAME}" WITH (FORCE)`);
  await admin.query(`CREATE DATABASE "${MIGRATION_DB_NAME}"`);

  sequelize = createSequelize(TEST_URL, MIGRATION_DB_NAME);
  await sequelize.authenticate();

  // 1. Схема v1: применяются только миграции 001–005.
  await runMigrations(sequelize, { upTo: V1_LAST_MIGRATION });

  // 2. Демо-данные v1.
  await seedV1Data(sequelize);

  // 3. Снапшот агрегатов v1.
  v1Snapshot = await captureV1Snapshot(sequelize);

  // 4. Запуск v2: миграции 006–010 (включая миграцию данных) выполняются автоматически.
  await runMigrations(sequelize);

  // 5. Агрегаты v2.
  v2State = await captureV2State(sequelize);
});

afterAll(async () => {
  await sequelize?.close();
  await admin?.query(`DROP DATABASE IF EXISTS "${MIGRATION_DB_NAME}" WITH (FORCE)`);
  await admin?.close();
});

describe('Миграция v1→v2 (T7)', () => {
  it('сохраняет каталог и журнал и проходит сверку инвариантов', () => {
    expect(v1Snapshot.counts.products).toBe(2);
    expect(v1Snapshot.counts.operations).toBe(3);

    expect(verifyMigration(v1Snapshot, v2State)).toEqual([]);
    expect(() => assertMigrationValid(v1Snapshot, v2State)).not.toThrow();
  });

  it('сохраняет количество товаров, категорий и операций', () => {
    expect(v2State.counts).toEqual(v1Snapshot.counts);
  });

  it('сохраняет множество operations.idempotency_key', () => {
    expect([...v2State.idempotencyKeys].sort()).toEqual([...v1Snapshot.idempotencyKeys].sort());
  });

  it('переносит остатки v1 на склад по умолчанию', async () => {
    const warehouseId = await mainWarehouseId(sequelize);
    expect(warehouseId).not.toBeNull();

    const rows = await sequelize.query<{
      product_id: string;
      quantity: number;
      initial_quantity: number;
    }>(
      `SELECT "product_id", "quantity", "initial_quantity" FROM "stocks" WHERE "warehouse_id" = :id`,
      { type: QueryTypes.SELECT, replacements: { id: warehouseId } },
    );
    const byProduct = new Map(rows.map((row) => [row.product_id, row]));

    expect(byProduct.get(productIdWithStock)?.quantity).toBe(100);
    expect(byProduct.get(productIdWithStock)?.initial_quantity).toBe(40);
    expect(byProduct.get(productIdZeroStock)?.quantity).toBe(0);
    expect(byProduct.get(productIdZeroStock)?.initial_quantity).toBe(0);
  });

  it('привязывает все операции к складу по умолчанию', async () => {
    const warehouseId = await mainWarehouseId(sequelize);
    const dangling = await readCount(
      sequelize,
      `SELECT count(*)::int AS "count" FROM "operations"
       WHERE "warehouse_id" IS NULL OR "warehouse_id" <> :warehouseId`,
      { warehouseId },
    );
    expect(dangling).toBe(0);
  });

  it('идемпотентен: повторный запуск миграций не меняет данные', async () => {
    await runMigrations(sequelize);
    const state = await captureV2State(sequelize);
    expect(verifyMigration(v1Snapshot, state)).toEqual([]);
  });

  it('снапшот v1 переживает сериализацию и остаётся согласованным', async () => {
    const restored = parseSnapshot(serializeSnapshot(v1Snapshot));
    const state = await captureV2State(sequelize);
    expect(verifyMigration(restored, state)).toEqual([]);
  });

  it('падает при искусственном расхождении остатка (негативный кейс)', async () => {
    const [row] = await sequelize.query<{ quantity: number }>(
      `SELECT "quantity" FROM "stocks" WHERE "product_id" = :id`,
      { type: QueryTypes.SELECT, replacements: { id: productIdWithStock } },
    );
    const original = Number(row?.quantity ?? 0);

    await sequelize.query(
      `UPDATE "stocks" SET "quantity" = "quantity" + 1 WHERE "product_id" = :id`,
      {
        replacements: { id: productIdWithStock },
      },
    );

    const corrupted = await captureV2State(sequelize);
    expect(verifyMigration(v1Snapshot, corrupted).length).toBeGreaterThan(0);
    expect(() => assertMigrationValid(v1Snapshot, corrupted)).toThrow(/stock_total/);

    await sequelize.query(`UPDATE "stocks" SET "quantity" = :quantity WHERE "product_id" = :id`, {
      replacements: { quantity: original, id: productIdWithStock },
    });
    const restored = await captureV2State(sequelize);
    expect(verifyMigration(v1Snapshot, restored)).toEqual([]);
  });

  it('падает при искусственном расхождении начального остатка (негативный кейс)', async () => {
    const [row] = await sequelize.query<{ initial_quantity: number }>(
      `SELECT "initial_quantity" FROM "stocks" WHERE "product_id" = :id`,
      { type: QueryTypes.SELECT, replacements: { id: productIdWithStock } },
    );
    const original = Number(row?.initial_quantity ?? 0);

    await sequelize.query(
      `UPDATE "stocks" SET "initial_quantity" = "initial_quantity" + 1 WHERE "product_id" = :id`,
      { replacements: { id: productIdWithStock } },
    );

    const corrupted = await captureV2State(sequelize);
    expect(verifyMigration(v1Snapshot, corrupted).length).toBeGreaterThan(0);
    expect(() => assertMigrationValid(v1Snapshot, corrupted)).toThrow(/initial_stock/);

    await sequelize.query(
      `UPDATE "stocks" SET "initial_quantity" = :initialQuantity WHERE "product_id" = :id`,
      { replacements: { initialQuantity: original, id: productIdWithStock } },
    );
    const restored = await captureV2State(sequelize);
    expect(verifyMigration(v1Snapshot, restored)).toEqual([]);
  });
});
