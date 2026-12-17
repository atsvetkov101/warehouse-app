import { QueryInterface, QueryTypes } from 'sequelize';
import { PRODUCT_COUNT, productId } from './004-products';

type WarehouseRow = { id: string; code: string };

/** Распределяет начальные остатки по складам (идемпотентно, BR-2 для нетронутых пар). */
export async function up(queryInterface: QueryInterface): Promise<void> {
  const { sequelize } = queryInterface;

  const warehouses = await sequelize.query<WarehouseRow>(`SELECT "id", "code" FROM "warehouses"`, {
    type: QueryTypes.SELECT,
  });
  const byCode = new Map(warehouses.map((w) => [w.code, w.id]));
  const main = byCode.get('MAIN');
  const res = byCode.get('RES');
  const shop = byCode.get('SHOP');
  if (!main) {
    return;
  }

  const insertStock = async (
    product: string,
    warehouse: string,
    quantity: number,
  ): Promise<void> => {
    await sequelize.query(
      `INSERT INTO "stocks" ("id", "product_id", "warehouse_id", "quantity", "initial_quantity")
       VALUES (gen_random_uuid(), :product, :warehouse, :quantity, :quantity)
       ON CONFLICT ("product_id", "warehouse_id") DO NOTHING`,
      { replacements: { product, warehouse, quantity } },
    );
  };

  for (let n = 1; n <= PRODUCT_COUNT; n += 1) {
    const pid = productId(n);
    // +10 — гарантируем ненулевой стартовый остаток, чтобы демо-операции не упирались в BR-1.
    await insertStock(pid, main, ((n * 7) % 91) + 10);
    if (res) {
      await insertStock(pid, res, (n * 5) % 31);
    }
    if (shop) {
      await insertStock(pid, shop, (n * 2) % 11);
    }
  }
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.query(
    `DELETE FROM "stocks" WHERE "product_id" LIKE 'a0000000-0000-4000-8000-%'`,
  );
}
