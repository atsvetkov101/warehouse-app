import { QueryInterface } from 'sequelize';

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.query(
    'ALTER TABLE operations ALTER COLUMN warehouse_id SET NOT NULL',
  );
  await queryInterface.removeColumn('products', 'stock_count');
  await queryInterface.removeColumn('products', 'initial_stock');
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.addColumn('products', 'stock_count', {
    type: 'integer',
    allowNull: false,
    defaultValue: 0,
  });
  await queryInterface.addColumn('products', 'initial_stock', {
    type: 'integer',
    allowNull: false,
    defaultValue: 0,
  });

  // Восстанавливаем денормализованные остатки из stocks.
  await queryInterface.sequelize.query(
    `UPDATE "products" p
     SET "stock_count" = COALESCE((SELECT SUM(s."quantity") FROM "stocks" s WHERE s."product_id" = p."id"), 0),
         "initial_stock" = COALESCE((
           SELECT s."initial_quantity"
           FROM "stocks" s
           JOIN "warehouses" w ON w."id" = s."warehouse_id"
           WHERE s."product_id" = p."id" AND w."code" = 'MAIN'
           LIMIT 1
         ), 0)`,
  );

  await queryInterface.sequelize.query(
    'ALTER TABLE operations ALTER COLUMN warehouse_id DROP NOT NULL',
  );
}
