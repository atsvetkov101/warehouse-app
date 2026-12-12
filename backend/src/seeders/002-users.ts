import { QueryInterface } from 'sequelize';
import * as bcrypt from 'bcryptjs';

const ADMIN_ROLE_ID = '11111111-1111-4111-8111-111111111111';
const EMPLOYEE_ROLE_ID = '22222222-2222-4222-8222-222222222222';

type UserSeed = {
  readonly id: string;
  readonly username: string;
  readonly password: string;
  readonly displayName: string;
  readonly roleId: string;
};

const USER_SEEDS: readonly UserSeed[] = [
  {
    id: 'b0000000-0000-4000-8000-000000000001',
    username: 'admin',
    password: 'admin123',
    displayName: 'Администратор',
    roleId: ADMIN_ROLE_ID,
  },
  {
    id: 'b0000000-0000-4000-8000-000000000002',
    username: 'employee1',
    password: 'emp123',
    displayName: 'Сотрудник 1',
    roleId: EMPLOYEE_ROLE_ID,
  },
  {
    id: 'b0000000-0000-4000-8000-000000000003',
    username: 'employee2',
    password: 'emp123',
    displayName: 'Сотрудник 2',
    roleId: EMPLOYEE_ROLE_ID,
  },
];

export async function up(queryInterface: QueryInterface): Promise<void> {
  const { sequelize } = queryInterface;

  for (const seed of USER_SEEDS) {
    const passwordHash = await bcrypt.hash(seed.password, 10);
    await sequelize.query(
      `INSERT INTO "users" ("id", "username", "password_hash", "display_name", "role_id", "is_active")
       VALUES (:id, :username, :passwordHash, :displayName, :roleId, true)
       ON CONFLICT ("username") DO UPDATE
         SET "password_hash" = EXCLUDED."password_hash",
             "display_name" = EXCLUDED."display_name",
             "role_id" = EXCLUDED."role_id",
             "is_active" = EXCLUDED."is_active"`,
      {
        replacements: {
          id: seed.id,
          username: seed.username,
          passwordHash,
          displayName: seed.displayName,
          roleId: seed.roleId,
        },
      },
    );
  }
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.query(
    `DELETE FROM "users" WHERE "username" IN ('admin', 'employee1', 'employee2')`,
  );
}
