import { QueryInterface } from 'sequelize';

/** Идентификатор склада по умолчанию (совместим с миграцией 009 и демо-складами). */
export const WAREHOUSE_MAIN_ID = 'f0000000-0000-4000-8000-000000000001';

/**
 * Системный сидер: гарантирует наличие склада по умолчанию (`code = MAIN`).
 *
 * Это **не** тестовые данные: склад по умолчанию нужен приложению (операции и
 * остатки привязаны к складу). Поэтому сидер применяется всегда и идемпотентно —
 * в том числе на существующей БД пользователя, обновившегося с v1 на v2.
 *
 * `ON CONFLICT DO NOTHING` (а не `DO UPDATE`) — чтобы не перезаписывать данные
 * пользователя, если склад уже существует.
 */
export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.query(
    `INSERT INTO "warehouses" ("id", "name", "code", "address", "is_active")
     VALUES (:id, 'Основной', 'MAIN', 'Москва, ул. Складская, 1', true)
     ON CONFLICT ("code") DO NOTHING`,
    { replacements: { id: WAREHOUSE_MAIN_ID } },
  );
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.query(`DELETE FROM "warehouses" WHERE "code" = 'MAIN'`);
}
