import { QueryInterface } from 'sequelize';

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.createTable('roles', {
    id: { type: 'uuid', primaryKey: true },
    name: { type: 'varchar(32)', allowNull: false, unique: true },
    description: { type: 'text', allowNull: true },
    created_at: { type: 'timestamptz', allowNull: false, defaultValue: 'now()' },
  });
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.dropTable('roles');
}
