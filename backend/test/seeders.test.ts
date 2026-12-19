import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations, runSeeders } from '../src/database/run-migrations';

/**
 * TASK11: сидеры не должны повреждать БД существующего пользователя.
 *
 * Демонстрационные данные заливаются только на «чистой» БД. На БД с данными
 * пользователя (обновление v1→v2) демо-сидеры пропускаются, а обязательные
 * (не тестовые) данные — склад по умолчанию и роли — обеспечиваются идемпотентно.
 *
 * Сценарий воспроизводится в отдельной временной БД, как проверка миграции (T7).
 */

const TEST_URL =
  process.env.DATABASE_URL_TEST ?? 'postgres://postgres:postgres@localhost:5432/warehouse_test';

const SEEDERS_DB_NAME = 'warehouse_seeders_test';
const ADMIN_ROLE_ID = '11111111-1111-4111-8111-111111111111';
const REAL_ADMIN_PASSWORD_HASH = 'real-password-hash-do-not-overwrite';
const REAL_ADMIN_DISPLAY_NAME = 'Настоящий администратор';
const REAL_ROLE_DESCRIPTION = 'Настоящая роль администратора';

type CountableTable = 'roles' | 'users' | 'categories' | 'products' | 'warehouses' | 'operations';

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

async function recreateDatabase(): Promise<void> {
  await sequelize?.close();
  await admin.query(`DROP DATABASE IF EXISTS "${SEEDERS_DB_NAME}" WITH (FORCE)`);
  await admin.query(`CREATE DATABASE "${SEEDERS_DB_NAME}"`);
  sequelize = createSequelize(TEST_URL, SEEDERS_DB_NAME);
  await sequelize.authenticate();
  await runMigrations(sequelize);
}

async function readCount(table: CountableTable): Promise<number> {
  const [row] = await sequelize.query<{ count: number }>(
    `SELECT count(*)::int AS "count" FROM "${table}"`,
    { type: QueryTypes.SELECT },
  );
  return Number(row?.count ?? 0);
}

async function countWarehousesByCode(code: string): Promise<number> {
  const [row] = await sequelize.query<{ count: number }>(
    `SELECT count(*)::int AS "count" FROM "warehouses" WHERE "code" = :code`,
    { type: QueryTypes.SELECT, replacements: { code } },
  );
  return Number(row?.count ?? 0);
}

/** Данные «пользователя» — как после развёртывания v1 и обновления до v2. */
async function seedExistingUserData(): Promise<void> {
  await sequelize.query(
    `INSERT INTO "roles" ("id", "name", "description")
     VALUES (:admin, 'admin', :description)`,
    { replacements: { admin: ADMIN_ROLE_ID, description: REAL_ROLE_DESCRIPTION } },
  );
  await sequelize.query(
    `INSERT INTO "users" ("id", "username", "password_hash", "display_name", "role_id", "is_active")
     VALUES (gen_random_uuid(), 'admin', :hash, :displayName, :role, true)`,
    {
      replacements: {
        hash: REAL_ADMIN_PASSWORD_HASH,
        displayName: REAL_ADMIN_DISPLAY_NAME,
        role: ADMIN_ROLE_ID,
      },
    },
  );
  await sequelize.query(
    `INSERT INTO "categories" ("id", "name", "description")
     VALUES (gen_random_uuid(), 'Настоящая категория', NULL)`,
  );
  await sequelize.query(
    `INSERT INTO "products" ("id", "name", "sku", "category_id", "unit", "is_active")
     SELECT gen_random_uuid(), 'Настоящий товар', NULL, c."id", 'шт', true
     FROM "categories" c WHERE c."name" = 'Настоящая категория'`,
  );
}

beforeAll(async () => {
  admin = createSequelize(TEST_URL, 'postgres');
  await admin.authenticate();
});

afterAll(async () => {
  await sequelize?.close();
  await admin?.query(`DROP DATABASE IF EXISTS "${SEEDERS_DB_NAME}" WITH (FORCE)`);
  await admin?.close();
});

describe('Сидеры на чистой БД', () => {
  beforeAll(async () => {
    await recreateDatabase();
    await runSeeders(sequelize);
  });

  it('заливает демо-данные (пользователи, товары, склады, операции)', async () => {
    expect(await readCount('users')).toBe(3);
    expect(await readCount('categories')).toBe(6);
    expect(await readCount('products')).toBe(54);
    expect(await readCount('warehouses')).toBe(3);
    expect(await readCount('operations')).toBeGreaterThanOrEqual(20);
  });

  it('обеспечивает обязательные данные (роли и склад по умолчанию MAIN)', async () => {
    expect(await readCount('roles')).toBe(2);
    expect(await countWarehousesByCode('MAIN')).toBe(1);
  });
});

describe('Сидеры на БД с данными пользователя', () => {
  beforeAll(async () => {
    await recreateDatabase();
    await seedExistingUserData();
    await runSeeders(sequelize);
  });

  it('не заливает демо-данные', async () => {
    expect(await readCount('users')).toBe(1);
    expect(await readCount('categories')).toBe(1);
    expect(await readCount('products')).toBe(1);
    expect(await readCount('operations')).toBe(0);
    expect(await readCount('warehouses')).toBe(1);
    expect(await countWarehousesByCode('RES')).toBe(0);
    expect(await countWarehousesByCode('SHOP')).toBe(0);
  });

  it('не повреждает данные пользователя (пароль, имя и роль не перезаписаны)', async () => {
    const [user] = await sequelize.query<{ password_hash: string; display_name: string }>(
      `SELECT "password_hash", "display_name" FROM "users" WHERE "username" = 'admin'`,
      { type: QueryTypes.SELECT },
    );
    expect(user?.password_hash).toBe(REAL_ADMIN_PASSWORD_HASH);
    expect(user?.display_name).toBe(REAL_ADMIN_DISPLAY_NAME);

    const [role] = await sequelize.query<{ description: string }>(
      `SELECT "description" FROM "roles" WHERE "name" = 'admin'`,
      { type: QueryTypes.SELECT },
    );
    expect(role?.description).toBe(REAL_ROLE_DESCRIPTION);
  });

  it('обеспечивает обязательные данные (роли и склад по умолчанию MAIN)', async () => {
    expect(await readCount('roles')).toBe(2);
    expect(await countWarehousesByCode('MAIN')).toBe(1);
  });

  it('идемпотентен: повторный запуск не меняет данные', async () => {
    await runSeeders(sequelize);
    expect(await readCount('users')).toBe(1);
    expect(await readCount('categories')).toBe(1);
    expect(await readCount('products')).toBe(1);
    expect(await readCount('operations')).toBe(0);
    expect(await readCount('roles')).toBe(2);
  });
});
