import { QueryInterface } from 'sequelize';

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.createTable('products', {
    id: { type: 'uuid', primaryKey: true },
    name: { type: 'varchar(128)', allowNull: false },
    sku: { type: 'varchar(64)', allowNull: true, unique: true },
    category_id: {
      type: 'uuid',
      allowNull: false,
      references: { model: 'categories', key: 'id' },
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
    },
    unit: { type: 'varchar(16)', allowNull: false },
    stock_count: { type: 'integer', allowNull: false, defaultValue: 0 },
    initial_stock: { type: 'integer', allowNull: false, defaultValue: 0 },
    is_active: { type: 'boolean', allowNull: false, defaultValue: true },
    created_at: { type: 'timestamptz', allowNull: false, defaultValue: 'now()' },
    updated_at: { type: 'timestamptz', allowNull: false, defaultValue: 'now()' },
  });

  await queryInterface.sequelize.query(
    'ALTER TABLE products ADD CONSTRAINT chk_products_stock_nonnegative CHECK (stock_count >= 0)',
  );
  await queryInterface.sequelize.query(
    'ALTER TABLE products ADD CONSTRAINT chk_products_initial_nonnegative CHECK (initial_stock >= 0)',
  );

  await queryInterface.addIndex('products', ['category_id']);
  await queryInterface.sequelize.query(
    'CREATE INDEX idx_products_name_lower ON products (LOWER(name))',
  );
  await queryInterface.addIndex('products', ['is_active']);
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.query('DROP INDEX IF EXISTS idx_products_name_lower');
  await queryInterface.dropTable('products');
}
