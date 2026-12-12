import { QueryInterface } from 'sequelize';
import * as m001 from '../migrations/001-create-roles';
import * as m002 from '../migrations/002-create-users';
import * as m003 from '../migrations/003-create-categories';
import * as m004 from '../migrations/004-create-products';
import * as m005 from '../migrations/005-create-operations';
import * as s001 from '../seeders/001-roles';
import * as s002 from '../seeders/002-users';
import * as s003 from '../seeders/003-categories';
import * as s004 from '../seeders/004-products';
import * as s005 from '../seeders/005-operations';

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
];

export const SEEDERS: RegistryEntry[] = [
  { name: '001-roles.ts', module: s001 },
  { name: '002-users.ts', module: s002 },
  { name: '003-categories.ts', module: s003 },
  { name: '004-products.ts', module: s004 },
  { name: '005-operations.ts', module: s005 },
];
