import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { QueryTypes, Sequelize } from 'sequelize';

/**
 * Сохранение структуры и данных БД `warehouse` (PostgreSQL) в Markdown.
 *
 * Чтение (зависит от БД) и рендеринг (чистые функции) разделены — последний
 * покрыт unit-тестами. Файлы детерминированы: таблицы, колонки, ограничения,
 * индексы и строки данных сортируются стабильно, чтобы служить эталоном для
 * сравнения между версиями/окружениями (см. `tasks/TASK12-scripts-for-db.md`).
 */

/** Тип ограничения (по `pg_constraint.contype`). */
export type ConstraintKind =
  'PRIMARY KEY' | 'UNIQUE' | 'FOREIGN KEY' | 'CHECK' | 'EXCLUDE' | 'OTHER';

/** Описание колонки таблицы. */
export type ColumnInfo = {
  readonly name: string;
  readonly type: string;
  readonly nullable: boolean;
  readonly defaultValue: string | null;
};

/** Описание ограничения таблицы. */
export type ConstraintInfo = {
  readonly name: string;
  readonly kind: ConstraintKind;
  readonly definition: string;
};

/** Описание индекса таблицы. */
export type IndexInfo = {
  readonly name: string;
  readonly definition: string;
};

/** Структура одной таблицы (колонки, ограничения, индексы, первичный ключ). */
export type TableStructure = {
  readonly name: string;
  readonly columns: readonly ColumnInfo[];
  readonly constraints: readonly ConstraintInfo[];
  readonly indexes: readonly IndexInfo[];
  readonly primaryKey: readonly string[];
};

/** Данные одной таблицы: колонки в порядке схемы и отсортированные строки. */
export type TableData = {
  readonly name: string;
  readonly columns: readonly string[];
  readonly primaryKey: readonly string[];
  readonly rows: readonly (readonly unknown[])[];
};

/** Параметры дампа. */
export type DumpOptions = {
  /** Схема БД. По умолчанию — `public`. */
  readonly schema?: string;
};

/** Результат генерации файла дампа. */
export type DumpResult = {
  readonly filePath: string;
  readonly tableCount: number;
  readonly rowCount: number;
};

const DEFAULT_SCHEMA = 'public';

// Порядок сортировки ограничений — стабильный и не зависящий от окружения.
const CONSTRAINT_KIND_ORDER: readonly ConstraintKind[] = [
  'PRIMARY KEY',
  'UNIQUE',
  'FOREIGN KEY',
  'CHECK',
  'EXCLUDE',
  'OTHER',
];

type TableRow = { table_name: string };
type ColumnRow = {
  table_name: string;
  column_name: string;
  data_type: string;
  character_maximum_length: number | null;
  numeric_precision: number | null;
  numeric_scale: number | null;
  is_nullable: string;
  column_default: string | null;
};
type ConstraintRow = {
  table_name: string;
  constraint_name: string;
  constraint_type: string;
  definition: string;
};
type IndexRow = { tablename: string; indexname: string; indexdef: string };
type PrimaryKeyRow = { table_name: string; column_name: string };

const TABLES_SQL = `
  SELECT table_name
  FROM information_schema.tables
  WHERE table_schema = :schema AND table_type = 'BASE TABLE'
  ORDER BY table_name`;

const COLUMNS_SQL = `
  SELECT table_name, column_name, data_type,
         character_maximum_length, numeric_precision, numeric_scale,
         is_nullable, column_default, ordinal_position
  FROM information_schema.columns
  WHERE table_schema = :schema
  ORDER BY table_name, ordinal_position`;

const CONSTRAINTS_SQL = `
  SELECT t.relname AS table_name,
         c.conname AS constraint_name,
         c.contype AS constraint_type,
         pg_get_constraintdef(c.oid) AS definition
  FROM pg_constraint c
  JOIN pg_class t ON t.oid = c.conrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = :schema
  ORDER BY t.relname, c.conname`;

const INDEXES_SQL = `
  SELECT tablename, indexname, indexdef
  FROM pg_indexes
  WHERE schemaname = :schema
  ORDER BY tablename, indexname`;

const PRIMARY_KEYS_SQL = `
  SELECT t.relname AS table_name, a.attname AS column_name
  FROM pg_index i
  JOIN pg_class t ON t.oid = i.indrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY (i.indkey)
  WHERE n.nspname = :schema AND i.indisprimary
  ORDER BY t.relname, array_position(i.indkey, a.attnum)`;

/** Сравнение строк по кодам символов (детерминированно, без зависимости от локали). */
function compareStrings(a: string, b: string): number {
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }
  return 0;
}

function groupBy<T, K>(items: readonly T[], key: (item: T) => K): Map<K, T[]> {
  const grouped = new Map<K, T[]>();
  for (const item of items) {
    const bucketKey = key(item);
    const bucket = grouped.get(bucketKey);
    if (bucket) {
      bucket.push(item);
    } else {
      grouped.set(bucketKey, [item]);
    }
  }
  return grouped;
}

function toConstraintKind(contype: string): ConstraintKind {
  switch (contype) {
    case 'p':
      return 'PRIMARY KEY';
    case 'u':
      return 'UNIQUE';
    case 'f':
      return 'FOREIGN KEY';
    case 'c':
      return 'CHECK';
    case 'x':
      return 'EXCLUDE';
    default:
      return 'OTHER';
  }
}

function compareConstraints(a: ConstraintInfo, b: ConstraintInfo): number {
  const byKind = CONSTRAINT_KIND_ORDER.indexOf(a.kind) - CONSTRAINT_KIND_ORDER.indexOf(b.kind);
  return byKind !== 0 ? byKind : compareStrings(a.name, b.name);
}

/** Человекочитаемый тип колонки: `character varying(64)`, `numeric(10,2)` и т.п. */
function formatColumnType(row: ColumnRow): string {
  if (row.character_maximum_length !== null) {
    return `${row.data_type}(${row.character_maximum_length})`;
  }
  if (row.numeric_precision !== null && row.numeric_scale !== null) {
    return `${row.data_type}(${row.numeric_precision},${row.numeric_scale})`;
  }
  if (row.numeric_precision !== null) {
    return `${row.data_type}(${row.numeric_precision})`;
  }
  return row.data_type;
}

/**
 * Вычитывает структуру всех таблиц схемы (по умолчанию `public`).
 * Таблицы, колонки, ограничения и индексы возвращаются отсортированными.
 */
export async function readDatabaseStructure(
  sequelize: Sequelize,
  options: DumpOptions = {},
): Promise<TableStructure[]> {
  const schema = options.schema ?? DEFAULT_SCHEMA;
  const replacements = { schema };

  const [tableRows, columnRows, constraintRows, indexRows, primaryKeyRows] = await Promise.all([
    sequelize.query<TableRow>(TABLES_SQL, { type: QueryTypes.SELECT, replacements }),
    sequelize.query<ColumnRow>(COLUMNS_SQL, { type: QueryTypes.SELECT, replacements }),
    sequelize.query<ConstraintRow>(CONSTRAINTS_SQL, { type: QueryTypes.SELECT, replacements }),
    sequelize.query<IndexRow>(INDEXES_SQL, { type: QueryTypes.SELECT, replacements }),
    sequelize.query<PrimaryKeyRow>(PRIMARY_KEYS_SQL, { type: QueryTypes.SELECT, replacements }),
  ]);

  const columnsByTable = groupBy(columnRows, (row) => row.table_name);
  const constraintsByTable = groupBy(constraintRows, (row) => row.table_name);
  const indexesByTable = groupBy(indexRows, (row) => row.tablename);
  const primaryKeyByTable = groupBy(primaryKeyRows, (row) => row.table_name);

  return tableRows
    .map((row): TableStructure => {
      const name = row.table_name;
      const columns = (columnsByTable.get(name) ?? []).map((column): ColumnInfo => ({
        name: column.column_name,
        type: formatColumnType(column),
        nullable: column.is_nullable === 'YES',
        defaultValue: column.column_default,
      }));
      const constraints = (constraintsByTable.get(name) ?? [])
        .map((constraint): ConstraintInfo => ({
          name: constraint.constraint_name,
          kind: toConstraintKind(constraint.constraint_type),
          definition: constraint.definition,
        }))
        .sort(compareConstraints);
      const indexes = (indexesByTable.get(name) ?? [])
        .map((index): IndexInfo => ({ name: index.indexname, definition: index.indexdef }))
        .sort((a, b) => compareStrings(a.name, b.name));
      const primaryKey = (primaryKeyByTable.get(name) ?? []).map((row) => row.column_name);
      return { name, columns, constraints, indexes, primaryKey };
    })
    .sort((a, b) => compareStrings(a.name, b.name));
}

/** Ключ сравнения значения для сортировки строк (детерминированный). */
function toSortKey(value: unknown): string {
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === 'object' && value !== null) {
    return JSON.stringify(value);
  }
  return String(value);
}

function compareValues(a: unknown, b: unknown): number {
  if (a === b) {
    return 0;
  }
  if (a === null || a === undefined) {
    return -1;
  }
  if (b === null || b === undefined) {
    return 1;
  }
  return compareStrings(toSortKey(a), toSortKey(b));
}

/**
 * Сортирует строки по колонкам первичного ключа, а при его отсутствии — по всем
 * колонкам. `NULL` считается наименьшим значением.
 */
export function sortRows(params: {
  readonly rows: readonly Record<string, unknown>[];
  readonly primaryKey: readonly string[];
  readonly allColumns: readonly string[];
}): Record<string, unknown>[] {
  const keys = params.primaryKey.length > 0 ? params.primaryKey : params.allColumns;
  return [...params.rows].sort((a, b) => {
    for (const key of keys) {
      const comparison = compareValues(a[key], b[key]);
      if (comparison !== 0) {
        return comparison;
      }
    }
    return 0;
  });
}

function escapeIdentifier(identifier: string): string {
  return identifier.replace(/"/g, '""');
}

/**
 * Вычитывает данные всех таблиц схемы. Колонки — в порядке схемы, строки —
 * отсортированы (по первичному ключу, иначе по всем колонкам).
 */
export async function readDatabaseData(
  sequelize: Sequelize,
  options: DumpOptions = {},
): Promise<TableData[]> {
  const structure = await readDatabaseStructure(sequelize, options);
  const tables: TableData[] = [];

  for (const table of structure) {
    const columns = table.columns.map((column) => column.name);
    const rawRows = await sequelize.query<Record<string, unknown>>(
      `SELECT * FROM "${escapeIdentifier(table.name)}"`,
      { type: QueryTypes.SELECT },
    );
    const rows = sortRows({
      rows: rawRows,
      primaryKey: table.primaryKey,
      allColumns: columns,
    }).map((row) => columns.map((column) => row[column]));

    tables.push({ name: table.name, columns, primaryKey: table.primaryKey, rows });
  }

  return tables;
}

/** Экранирует значение для ячейки Markdown-таблицы. */
function escapeCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');
}

/** Форматирует значение БД для ячейки: `NULL`, булевы, даты, объекты/JSON. */
function formatCell(value: unknown): string {
  if (value === null || value === undefined) {
    return 'NULL';
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }
  return String(value);
}

/** Русская форма слова «строка» для заголовка таблицы данных. */
function pluralizeRows(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) {
    return 'строка';
  }
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) {
    return 'строки';
  }
  return 'строк';
}

/** Рендерит структуру таблиц в детерминированный Markdown. */
export function buildStructureDocument(
  tables: readonly TableStructure[],
  options: { readonly source?: string } = {},
): string {
  const lines: string[] = ['# Структура БД', ''];
  lines.push(`> Источник: ${options.source ?? 'PostgreSQL'} · Таблиц: ${tables.length}`);

  const orderedTables = [...tables].sort((a, b) => compareStrings(a.name, b.name));
  for (const table of orderedTables) {
    lines.push('', `## Таблица \`${table.name}\``, '');
    lines.push('| Колонка | Тип | NULL | По умолчанию |');
    lines.push('| ------- | --- | ---- | ------------ |');
    for (const column of table.columns) {
      const nullable = column.nullable ? 'YES' : 'NO';
      const defaultValue = escapeCell(column.defaultValue ?? '—');
      lines.push(
        `| \`${column.name}\` | ${escapeCell(column.type)} | ${nullable} | ${defaultValue} |`,
      );
    }

    if (table.constraints.length > 0) {
      lines.push('', '**Ограничения:**', '');
      const constraints = [...table.constraints].sort(compareConstraints);
      for (const constraint of constraints) {
        lines.push(`- \`${constraint.name}\` (${constraint.kind}): \`${constraint.definition}\``);
      }
    }

    if (table.indexes.length > 0) {
      lines.push('', '**Индексы:**', '');
      const indexes = [...table.indexes].sort((a, b) => compareStrings(a.name, b.name));
      for (const index of indexes) {
        lines.push(`- \`${index.name}\`: \`${index.definition}\``);
      }
    }

    if (table.primaryKey.length > 0) {
      lines.push('', `**Первичный ключ:** \`${table.primaryKey.join(', ')}\``);
    }
  }

  return `${lines.join('\n')}\n`;
}

/** Рендерит данные таблиц в детерминированный Markdown. */
export function buildDataDocument(
  tables: readonly TableData[],
  options: { readonly source?: string } = {},
): string {
  const lines: string[] = ['# Данные БД', ''];
  lines.push(`> Источник: ${options.source ?? 'PostgreSQL'} · Таблиц: ${tables.length}`);

  const orderedTables = [...tables].sort((a, b) => compareStrings(a.name, b.name));
  for (const table of orderedTables) {
    const count = table.rows.length;
    lines.push('', `## Таблица \`${table.name}\` — ${count} ${pluralizeRows(count)}`, '');
    lines.push(`| ${table.columns.map((column) => escapeCell(column)).join(' | ')} |`);
    lines.push(`| ${table.columns.map(() => '---').join(' | ')} |`);
    for (const row of table.rows) {
      lines.push(`| ${row.map((value) => escapeCell(formatCell(value))).join(' | ')} |`);
    }
  }

  return `${lines.join('\n')}\n`;
}

async function writeOutputFile(filePath: string, content: string): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, content, { encoding: 'utf8' });
}

/** Читает структуру БД и сохраняет её в Markdown-файл `filePath`. */
export async function generateStructureDump(
  sequelize: Sequelize,
  filePath: string,
  options: DumpOptions = {},
): Promise<DumpResult> {
  const tables = await readDatabaseStructure(sequelize, options);
  await writeOutputFile(filePath, buildStructureDocument(tables));
  return { filePath, tableCount: tables.length, rowCount: 0 };
}

/** Читает данные БД и сохраняет их в Markdown-файл `filePath`. */
export async function generateDataDump(
  sequelize: Sequelize,
  filePath: string,
  options: DumpOptions = {},
): Promise<DumpResult> {
  const tables = await readDatabaseData(sequelize, options);
  const rowCount = tables.reduce((sum, table) => sum + table.rows.length, 0);
  await writeOutputFile(filePath, buildDataDocument(tables));
  return { filePath, tableCount: tables.length, rowCount };
}
