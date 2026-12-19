import { QueryInterface } from 'sequelize';
import * as m001 from '../migrations/001-create-roles';
import * as m002 from '../migrations/002-create-users';
import * as m003 from '../migrations/003-create-categories';
import * as m004 from '../migrations/004-create-products';
import * as m005 from '../migrations/005-create-operations';
import * as m006 from '../migrations/006-create-warehouses';
import * as m007 from '../migrations/007-create-stocks';
import * as m008 from '../migrations/008-alter-operations-add-warehouse';
import * as m009 from '../migrations/009-migrate-v1-data-to-v2';
import * as m010 from '../migrations/010-finalize-products-and-operations';
import * as s000 from '../seeders/000-default-warehouse';
import * as s001 from '../seeders/001-roles';
import * as s002 from '../seeders/002-users';
import * as s003 from '../seeders/003-categories';
import * as s004 from '../seeders/004-products';
import * as s005 from '../seeders/005-warehouses';
import * as s006 from '../seeders/006-stocks';
import * as s007 from '../seeders/007-operations';

/**
 * Явный реестр миграций и сидеров для старт-раннера приложения.
 * Статические импорты (вместо glob) работают одинаково и в `dist/`, и в vitest.
 * При добавлении нового файла миграции/сидера — добавьте его в соответствующий массив.
 */
export type MigrationModule = {
  up: (queryInterface: QueryInterface) => Promise<void>;
  down?: (queryInterface: QueryInterface) => Promise<void>;
};

export type RegistryEntry = {
  name: string;
  module: MigrationModule;
};

// Имена совпадают с форматом sequelize-cli (basename с расширением .ts),
// чтобы состояние в SequelizeMeta/SequelizeData было совместимо между
// `sequelize-cli` и старт-раннером приложения.
export const MIGRATIONS: RegistryEntry[] = [
  { name: '001-create-roles.ts', module: m001 },
  { name: '002-create-users.ts', module: m002 },
  { name: '003-create-categories.ts', module: m003 },
  { name: '004-create-products.ts', module: m004 },
  { name: '005-create-operations.ts', module: m005 },
  { name: '006-create-warehouses.ts', module: m006 },
  { name: '007-create-stocks.ts', module: m007 },
  { name: '008-alter-operations-add-warehouse.ts', module: m008 },
  { name: '009-migrate-v1-data-to-v2.ts', module: m009 },
  { name: '010-finalize-products-and-operations.ts', module: m010 },
];

/**
 * Системные (обязательные, не тестовые) сидеры — применяются **всегда**
 * и идемпотентно: склад по умолчанию `MAIN` и роли `admin`/`employee`.
 * Обеспечивают работоспособность приложения на любой БД (в т.ч. после v1→v2).
 */
export const SYSTEM_SEEDERS: RegistryEntry[] = [
  { name: '000-default-warehouse.ts', module: s000 },
  { name: '001-roles.ts', module: s001 },
];

/**
 * Демонстрационные (тестовые) сидеры — применяются **только на чистой БД**,
 * чтобы не заливать тестовые данные в систему существующего пользователя.
 */
export const DEMO_SEEDERS: RegistryEntry[] = [
  { name: '002-users.ts', module: s002 },
  { name: '003-categories.ts', module: s003 },
  { name: '004-products.ts', module: s004 },
  { name: '005-warehouses.ts', module: s005 },
  { name: '006-stocks.ts', module: s006 },
  { name: '007-operations.ts', module: s007 },
];
