import { Logger } from '@nestjs/common';
import { QueryInterface } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { SequelizeStorage, Umzug } from 'umzug';
import { MIGRATIONS, RegistryEntry, SEEDERS } from './migrations.registry';

const logger = new Logger('DatabaseBootstrap');

function toUmzugMigrations(entries: RegistryEntry[]) {
  return entries.map((entry) => ({
    name: entry.name,
    up: async ({ context }: { context: QueryInterface }): Promise<void> => {
      await entry.module.up(context);
    },
    down: async ({ context }: { context: QueryInterface }): Promise<void> => {
      if (entry.module.down) {
        await entry.module.down(context);
      }
    },
  }));
}

/** Опции запуска миграций. */
export type RunMigrationsOptions = {
  /** Имя последней применяемой миграции (включительно); по умолчанию — все. */
  upTo?: string;
};

/**
 * Ограничивает набор миграций по `upTo` (включительно).
 * Используется проверкой миграции v1→v2, чтобы сначала воспроизвести схему v1.
 */
export function selectMigrations(entries: RegistryEntry[], upTo?: string): RegistryEntry[] {
  if (!upTo) {
    return entries;
  }
  const index = entries.findIndex((entry) => entry.name === upTo);
  if (index === -1) {
    throw new Error(`Unknown migration: ${upTo}`);
  }
  return entries.slice(0, index + 1);
}

/** Применяет только миграции (учёт в таблице SequelizeMeta). */
export async function runMigrations(
  sequelize: Sequelize,
  options: RunMigrationsOptions = {},
): Promise<void> {
  const migrations = new Umzug<QueryInterface>({
    migrations: toUmzugMigrations(selectMigrations(MIGRATIONS, options.upTo)),
    context: sequelize.getQueryInterface(),
    // Явное имя таблицы — совместимо с sequelize-cli (иначе `underscored`
    // приводит к `sequelize_meta`, и учёт миграций расходится).
    storage: new SequelizeStorage({ sequelize, tableName: 'SequelizeMeta' }),
    logger: undefined,
  });
  await migrations.up();
}

/** Применяет только сидеры (учёт в таблице SequelizeData). */
export async function runSeeders(sequelize: Sequelize): Promise<void> {
  const seeders = new Umzug<QueryInterface>({
    migrations: toUmzugMigrations(SEEDERS),
    context: sequelize.getQueryInterface(),
    storage: new SequelizeStorage({
      sequelize,
      modelName: 'SequelizeData',
      tableName: 'SequelizeData',
    }),
    logger: undefined,
  });
  await seeders.up();
}

/**
 * Прогоняет миграции и сидеры при старте приложения (после подключения к БД).
 * Идемпотентно: применяются только новые файлы.
 */
export async function runMigrationsAndSeeders(sequelize: Sequelize): Promise<void> {
  logger.log('Applying migrations...');
  await runMigrations(sequelize);

  logger.log('Applying seeders...');
  await runSeeders(sequelize);

  logger.log('Database is up to date.');
}
