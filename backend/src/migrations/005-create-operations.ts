import { QueryInterface } from 'sequelize';

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.createTable('operations', {
    id: { type: 'uuid', primaryKey: true },
    idempotency_key: { type: 'uuid', allowNull: false, unique: true },
    type: { type: 'varchar(16)', allowNull: false },
    product_id: {
      type: 'uuid',
      allowNull: false,
      references: { model: 'products', key: 'id' },
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
    },
    user_id: {
      type: 'uuid',
      allowNull: false,
      references: { model: 'users', key: 'id' },
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
    },
    recipient_name: { type: 'varchar(128)', allowNull: true },
    quantity: { type: 'integer', allowNull: false },
    comment: { type: 'text', allowNull: true },
    created_at: { type: 'timestamptz', allowNull: false, defaultValue: 'now()' },
  });

  await queryInterface.sequelize.query(
    "ALTER TABLE operations ADD CONSTRAINT chk_operations_type CHECK (type IN ('issue','return','restock'))",
  );
  await queryInterface.sequelize.query(
    'ALTER TABLE operations ADD CONSTRAINT chk_operations_quantity_positive CHECK (quantity > 0)',
  );

  await queryInterface.addIndex('operations', ['product_id', 'created_at'], {
    name: 'idx_operations_product_created',
  });
  await queryInterface.addIndex('operations', ['user_id', 'created_at'], {
    name: 'idx_operations_user_created',
  });
  await queryInterface.addIndex('operations', ['type', 'created_at'], {
    name: 'idx_operations_type_created',
  });
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.dropTable('operations');
}
