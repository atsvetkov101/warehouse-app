import { QueryInterface } from 'sequelize';

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.createTable('warehouses', {
    id: { type: 'uuid', primaryKey: true },
    name: { type: 'varchar(64)', allowNull: false, unique: true },
    code: { type: 'varchar(16)', allowNull: false, unique: true },
    address: { type: 'text', allowNull: true },
    is_active: { type: 'boolean', allowNull: false, defaultValue: true },
    created_at: { type: 'timestamptz', allowNull: false, defaultValue: 'now()' },
    updated_at: { type: 'timestamptz', allowNull: false, defaultValue: 'now()' },
  });

  await queryInterface.sequelize.query(
    'ALTER TABLE warehouses ADD CONSTRAINT chk_warehouses_name_len CHECK (char_length(name) BETWEEN 1 AND 64)',
  );
  await queryInterface.sequelize.query(
    'ALTER TABLE warehouses ADD CONSTRAINT chk_warehouses_code_len CHECK (char_length(code) BETWEEN 1 AND 16)',
  );
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.dropTable('warehouses');
}
