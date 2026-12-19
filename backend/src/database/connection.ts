import { Sequelize } from 'sequelize';

/** Строка подключения по умолчанию (совпадает с docker-compose и app.module). */
export const DEFAULT_DATABASE_URL = 'postgres://postgres:postgres@localhost:5432/warehouse';

/** Возвращает строку подключения из окружения либо значение по умолчанию. */
export function resolveDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  const url = env.DATABASE_URL?.trim();
  return url && url.length > 0 ? url : DEFAULT_DATABASE_URL;
}

/**
 * Создаёт соединение Sequelize (`dialect: postgres`) из строки подключения.
 * Использует `sequelize` (не `sequelize-typescript`): скриптам нужен только raw-SQL.
 */
export function createSequelize(url: string): Sequelize {
  const parsed = new URL(url);
  return new Sequelize({
    dialect: 'postgres',
    host: parsed.hostname,
    port: Number(parsed.port) || 5432,
    username: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database: parsed.pathname.replace(/^\//, ''),
    logging: false,
  });
}
