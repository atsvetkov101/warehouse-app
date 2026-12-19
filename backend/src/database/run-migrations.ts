import { Logger } from '@nestjs/common';
import { QueryInterface, QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { SequelizeStorage, Umzug } from 'umzug';
import { DEMO_SEEDERS, MIGRATIONS, RegistryEntry, SYSTEM_SEEDERS } from './migrations.registry';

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

/** Счётчики пользовательских данных для детекции «чистой» БД. */
export type SeedableDataCounts = {
  readonly users: number;
  readonly categories: number;
  readonly products: number;
  readonly operations: number;
};

type SeedableCountRow = {
  users: number;
  categories: number;
  products: number;
  operations: number;
};

/**
 * «Чистая» БД — нет пользовательских данных (только что созданная схема).
 * В этом случае допустимо залить демонстрационные данные. Если данные уже есть
 * (например, обновление v1→v2), демо-сидеры пропускаются, чтобы не повредить
 * данные пользователя.
 *
 * Признак считается по таблицам, которые заполняются только данными пользователя:
 * `users`, `categories`, `products`, `operations`. Таблицы `warehouses`/`roles`
 * не годятся — они заполняются миграцией и системными сидерами.
 */
export function isFreshDatabase(counts: SeedableDataCounts): boolean {
  return (
    counts.users === 0 &&
    counts.categories === 0 &&
    counts.products === 0 &&
    counts.operations === 0
  );
}

/** Читает счётчики пользовательских таблиц для детекции «чистой» БД. */
export async function readSeedableDataCounts(sequelize: Sequelize): Promise<SeedableDataCounts> {
  const [row] = await sequelize.query<SeedableCountRow>(
    `SELECT
       (SELECT count(*) FROM "users")::int AS "users",
       (SELECT count(*) FROM "categories")::int AS "categories",
       (SELECT count(*) FROM "products")::int AS "products",
       (SELECT count(*) FROM "operations")::int AS "operations"`,
    { type: QueryTypes.SELECT },
  );
  return {
    users: Number(row?.users ?? 0),
    categories: Number(row?.categories ?? 0),
    products: Number(row?.products ?? 0),
    operations: Number(row?.operations ?? 0),
  };
}

/** Применяет набор сидеров (учёт в таблице SequelizeData). */
async function applySeeders(sequelize: Sequelize, entries: RegistryEntry[]): Promise<void> {
  if (entries.length === 0) {
    return;
  }
  const seeders = new Umzug<QueryInterface>({
    migrations: toUmzugMigrations(entries),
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
 * Применяет сидеры (учёт в таблице SequelizeData).
 *
 * Системные (обязательные, не тестовые) данные обеспечиваются всегда и идемпотентно.
 * Демонстрационные данные заливаются только на «чистой» БД — чтобы не заливать
 * тестовые данные в систему существующего пользователя (например, при обновлении v1→v2).
 */
export async function runSeeders(sequelize: Sequelize): Promise<void> {
  await applySeeders(sequelize, SYSTEM_SEEDERS);

  const counts = await readSeedableDataCounts(sequelize);
  if (!isFreshDatabase(counts)) {
    logger.log('Existing data detected — demo seeders skipped (required data ensured).');
    return;
  }

  logger.log('Fresh database detected — applying demo seeders...');
  await applySeeders(sequelize, DEMO_SEEDERS);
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
