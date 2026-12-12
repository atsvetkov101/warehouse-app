import { QueryInterface } from 'sequelize';

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.createTable('users', {
    id: { type: 'uuid', primaryKey: true },
    username: { type: 'varchar(32)', allowNull: false, unique: true },
    password_hash: { type: 'varchar(100)', allowNull: false },
    display_name: { type: 'varchar(64)', allowNull: false },
    role_id: {
      type: 'uuid',
      allowNull: false,
      references: { model: 'roles', key: 'id' },
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
    },
    is_active: { type: 'boolean', allowNull: false, defaultValue: true },
    created_at: { type: 'timestamptz', allowNull: false, defaultValue: 'now()' },
    updated_at: { type: 'timestamptz', allowNull: false, defaultValue: 'now()' },
  });
  await queryInterface.addIndex('users', ['role_id']);
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.dropTable('users');
}
