import { QueryInterface } from 'sequelize';

export const WAREHOUSE_RES_ID = 'f0000000-0000-4000-8000-000000000002';
export const WAREHOUSE_SHOP_ID = 'f0000000-0000-4000-8000-000000000003';

type WarehouseSeed = {
  readonly id: string;
  readonly name: string;
  readonly code: string;
  readonly address: string;
};

/**
 * Демо-сидер: дополнительные склады для демонстрации мультискладности.
 *
 * Склад по умолчанию (`MAIN`) — обязательные (не тестовые) данные, создаётся
 * системным сидером `000-default-warehouse.ts` и здесь не дублируется.
 */
const WAREHOUSE_SEEDS: readonly WarehouseSeed[] = [
  { id: WAREHOUSE_RES_ID, name: 'Резервный', code: 'RES', address: 'Москва, ул. Запасная, 7' },
  { id: WAREHOUSE_SHOP_ID, name: 'Розничный', code: 'SHOP', address: 'Москва, ул. Торговая, 3' },
];

export async function up(queryInterface: QueryInterface): Promise<void> {
  const { sequelize } = queryInterface;
  for (const seed of WAREHOUSE_SEEDS) {
    await sequelize.query(
      `INSERT INTO "warehouses" ("id", "name", "code", "address", "is_active")
       VALUES (:id, :name, :code, :address, true)
       ON CONFLICT ("code") DO UPDATE
         SET "name" = EXCLUDED."name", "address" = EXCLUDED."address"`,
      { replacements: { ...seed } },
    );
  }
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.query(`DELETE FROM "warehouses" WHERE "code" IN ('RES', 'SHOP')`);
}
