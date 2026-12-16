import { Sequelize } from 'sequelize-typescript';
import { runMigrations } from '../src/database/run-migrations';

const TEST_URL =
  process.env.DATABASE_URL_TEST ?? 'postgres://postgres:postgres@localhost:5432/warehouse_test';

/**
 * Один раз перед всеми тестами: применяет миграции к тестовой БД
 * и очищает таблицы данных (учёт миграций/сидов сохраняется).
 */
export default async function globalSetup(): Promise<void> {
  const url = new URL(TEST_URL);
  const sequelize = new Sequelize({
    dialect: 'postgres',
    host: url.hostname,
    port: Number(url.port) || 5432,
    username: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.replace(/^\//, ''),
    logging: false,
  });

  await sequelize.authenticate();
  await runMigrations(sequelize);
  await sequelize.query(
    'TRUNCATE "operations", "stocks", "warehouses", "products", "users", "categories", "roles" RESTART IDENTITY CASCADE',
  );
  await sequelize.close();
}
