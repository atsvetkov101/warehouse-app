import { QueryInterface } from 'sequelize';

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.addColumn('operations', 'warehouse_id', {
    type: 'uuid',
    allowNull: true,
    references: { model: 'warehouses', key: 'id' },
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
  });
  await queryInterface.addColumn('operations', 'target_warehouse_id', {
    type: 'uuid',
    allowNull: true,
    references: { model: 'warehouses', key: 'id' },
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
  });

  // Расширяем набор допустимых типов операций (добавляем transfer).
  await queryInterface.sequelize.query(
    'ALTER TABLE operations DROP CONSTRAINT IF EXISTS chk_operations_type',
  );
  await queryInterface.sequelize.query(
    "ALTER TABLE operations ADD CONSTRAINT chk_operations_type CHECK (type IN ('issue','return','restock','transfer'))",
  );

  // transfer ⟺ задан склад-получатель; источник ≠ получатель.
  await queryInterface.sequelize.query(
    "ALTER TABLE operations ADD CONSTRAINT chk_operations_transfer_target CHECK ((type = 'transfer') = (target_warehouse_id IS NOT NULL))",
  );
  await queryInterface.sequelize.query(
    'ALTER TABLE operations ADD CONSTRAINT chk_operations_transfer_distinct CHECK (target_warehouse_id IS NULL OR target_warehouse_id <> warehouse_id)',
  );

  await queryInterface.addIndex('operations', ['warehouse_id', 'created_at'], {
    name: 'idx_operations_warehouse_created',
  });
  await queryInterface.addIndex('operations', ['target_warehouse_id', 'created_at'], {
    name: 'idx_operations_target_warehouse_created',
  });
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.removeIndex('operations', 'idx_operations_target_warehouse_created');
  await queryInterface.removeIndex('operations', 'idx_operations_warehouse_created');
  await queryInterface.sequelize.query(
    'ALTER TABLE operations DROP CONSTRAINT IF EXISTS chk_operations_transfer_distinct',
  );
  await queryInterface.sequelize.query(
    'ALTER TABLE operations DROP CONSTRAINT IF EXISTS chk_operations_transfer_target',
  );
  await queryInterface.sequelize.query(
    'ALTER TABLE operations DROP CONSTRAINT IF EXISTS chk_operations_type',
  );
  await queryInterface.sequelize.query(
    "ALTER TABLE operations ADD CONSTRAINT chk_operations_type CHECK (type IN ('issue','return','restock'))",
  );
  await queryInterface.removeColumn('operations', 'target_warehouse_id');
  await queryInterface.removeColumn('operations', 'warehouse_id');
}
