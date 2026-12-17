import { QueryInterface } from 'sequelize';

/**
 * Миграция данных v1→v2 (идемпотентная):
 *  1. склад по умолчанию (code = MAIN);
 *  2. перенос остатков products.stock_count/initial_stock в stocks;
 *  3. привязка существующих операций к складу по умолчанию.
 */
export async function up(queryInterface: QueryInterface): Promise<void> {
  const { sequelize } = queryInterface;

  await sequelize.query(
    `INSERT INTO "warehouses" ("id", "name", "code", "is_active", "created_at", "updated_at")
     SELECT gen_random_uuid(), 'Основной', 'MAIN', true, now(), now()
     WHERE NOT EXISTS (SELECT 1 FROM "warehouses" WHERE "code" = 'MAIN')`,
  );

  await sequelize.query(
    `INSERT INTO "stocks" ("id", "product_id", "warehouse_id", "quantity", "initial_quantity", "created_at", "updated_at")
     SELECT gen_random_uuid(), p."id", w."id", p."stock_count", p."initial_stock", now(), now()
     FROM "products" p
     CROSS JOIN (SELECT "id" FROM "warehouses" WHERE "code" = 'MAIN' LIMIT 1) w
     WHERE NOT EXISTS (SELECT 1 FROM "stocks" s WHERE s."product_id" = p."id")`,
  );

  await sequelize.query(
    `UPDATE "operations"
     SET "warehouse_id" = (SELECT "id" FROM "warehouses" WHERE "code" = 'MAIN' LIMIT 1)
     WHERE "warehouse_id" IS NULL`,
  );
}

/** Обратная денормализация выполняется в миграции 010 (down). */
export async function down(): Promise<void> {
  // NO-OP для данных: значения восстанавливаются при down миграции 010.
}
