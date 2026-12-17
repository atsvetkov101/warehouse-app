import { QueryInterface } from 'sequelize';

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.createTable('stocks', {
    id: { type: 'uuid', primaryKey: true },
    product_id: {
      type: 'uuid',
      allowNull: false,
      references: { model: 'products', key: 'id' },
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
    },
    warehouse_id: {
      type: 'uuid',
      allowNull: false,
      references: { model: 'warehouses', key: 'id' },
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
    },
    quantity: { type: 'integer', allowNull: false, defaultValue: 0 },
    initial_quantity: { type: 'integer', allowNull: false, defaultValue: 0 },
    created_at: { type: 'timestamptz', allowNull: false, defaultValue: 'now()' },
    updated_at: { type: 'timestamptz', allowNull: false, defaultValue: 'now()' },
  });

  await queryInterface.addConstraint('stocks', {
    fields: ['product_id', 'warehouse_id'],
    type: 'unique',
    name: 'uq_stocks_product_warehouse',
  });
  await queryInterface.sequelize.query(
    'ALTER TABLE stocks ADD CONSTRAINT chk_stocks_quantity_nonnegative CHECK (quantity >= 0)',
  );
  await queryInterface.sequelize.query(
    'ALTER TABLE stocks ADD CONSTRAINT chk_stocks_initial_nonnegative CHECK (initial_quantity >= 0)',
  );

  await queryInterface.addIndex('stocks', ['product_id'], { name: 'idx_stocks_product' });
  await queryInterface.addIndex('stocks', ['warehouse_id'], { name: 'idx_stocks_warehouse' });
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.dropTable('stocks');
}
