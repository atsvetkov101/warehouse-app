import { QueryInterface } from 'sequelize';

type RoleSeed = {
  readonly id: string;
  readonly name: string;
  readonly description: string;
};

const ROLE_SEEDS: readonly RoleSeed[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'admin',
    description: 'Администратор склада',
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'employee',
    description: 'Сотрудник склада',
  },
];

export async function up(queryInterface: QueryInterface): Promise<void> {
  const { sequelize } = queryInterface;
  await Promise.all(
    ROLE_SEEDS.map((role) =>
      sequelize.query(
        `INSERT INTO "roles" ("id", "name", "description")
         VALUES (:id, :name, :description)
         ON CONFLICT ("name") DO UPDATE
           SET "description" = EXCLUDED."description"`,
        { replacements: { ...role } },
      ),
    ),
  );
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.bulkDelete('roles', {});
}
