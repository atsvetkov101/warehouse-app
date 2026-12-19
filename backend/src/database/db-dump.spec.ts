import { describe, expect, it } from 'vitest';
import {
  buildDataDocument,
  buildStructureDocument,
  sortRows,
  type TableStructure,
} from './db-dump';

describe('buildStructureDocument', () => {
  it('renders tables alphabetically with columns, constraints and indexes sorted', () => {
    const tables: TableStructure[] = [
      {
        name: 'users',
        columns: [{ name: 'id', type: 'uuid', nullable: false, defaultValue: null }],
        constraints: [],
        indexes: [],
        primaryKey: ['id'],
      },
      {
        name: 'categories',
        columns: [
          { name: 'id', type: 'uuid', nullable: false, defaultValue: null },
          {
            name: 'name',
            type: 'character varying(64)',
            nullable: false,
            defaultValue: "'unknown'::character varying",
          },
        ],
        constraints: [
          {
            name: 'categories_name_check',
            kind: 'CHECK',
            definition: 'CHECK ((char_length(name) > 0))',
          },
          { name: 'categories_pkey', kind: 'PRIMARY KEY', definition: 'PRIMARY KEY (id)' },
        ],
        indexes: [
          {
            name: 'categories_pkey',
            definition: 'CREATE UNIQUE INDEX categories_pkey ON categories USING btree (id)',
          },
          {
            name: 'categories_name_idx',
            definition: 'CREATE INDEX categories_name_idx ON categories USING btree (name)',
          },
        ],
        primaryKey: ['id'],
      },
    ];

    const document = buildStructureDocument(tables, { source: 'test' });

    expect(document.indexOf('## Таблица `categories`')).toBeLessThan(
      document.indexOf('## Таблица `users`'),
    );
    expect(document).toContain('| `name` | character varying(64) | NO | ');
    expect(document).toContain('**Первичный ключ:** `id`');
    // PRIMARY KEY рендерится раньше CHECK
    expect(document.indexOf('`categories_pkey` (PRIMARY KEY)')).toBeLessThan(
      document.indexOf('`categories_name_check` (CHECK)'),
    );
    // индексы отсортированы по имени
    expect(document.indexOf('`categories_name_idx`')).toBeLessThan(
      document.indexOf('`categories_pkey`:'),
    );
  });

  it('marks nullable columns and default-less columns', () => {
    const tables: TableStructure[] = [
      {
        name: 't',
        columns: [
          { name: 'a', type: 'integer', nullable: true, defaultValue: null },
          { name: 'b', type: 'integer', nullable: false, defaultValue: '0' },
        ],
        constraints: [],
        indexes: [],
        primaryKey: [],
      },
    ];

    const document = buildStructureDocument(tables);

    expect(document).toContain('| `a` | integer | YES | — |');
    expect(document).toContain('| `b` | integer | NO | 0 |');
  });
});

describe('buildDataDocument', () => {
  it('formats NULL, booleans and dates, and escapes pipes and newlines', () => {
    const document = buildDataDocument(
      [
        {
          name: 'sample',
          columns: ['id', 'active', 'created_at', 'note'],
          primaryKey: ['id'],
          rows: [
            ['1', true, new Date('2020-01-02T03:04:05.000Z'), 'a|b'],
            ['2', null, new Date('2021-06-07T08:09:10.000Z'), 'line1\nline2'],
          ],
        },
      ],
      { source: 'test' },
    );

    expect(document).toContain('## Таблица `sample` — 2 строки');
    expect(document).toContain('| 1 | true | 2020-01-02T03:04:05.000Z | a\\|b |');
    expect(document).toContain('| 2 | NULL | 2021-06-07T08:09:10.000Z | line1<br>line2 |');
  });

  it('uses the correct Russian plural form for the row count', () => {
    const build = (rowCount: number): string =>
      buildDataDocument([
        {
          name: 't',
          columns: ['id'],
          primaryKey: ['id'],
          rows: Array.from({ length: rowCount }, (_, index) => [String(index)]),
        },
      ]);

    expect(build(1)).toContain('## Таблица `t` — 1 строка');
    expect(build(3)).toContain('## Таблица `t` — 3 строки');
    expect(build(5)).toContain('## Таблица `t` — 5 строк');
    expect(build(11)).toContain('## Таблица `t` — 11 строк');
  });
});

describe('sortRows', () => {
  it('sorts rows by the primary key treating NULL as the smallest value', () => {
    const rows = [
      { id: 'b', name: 'x' },
      { id: 'a', name: 'y' },
      { id: null, name: 'z' },
    ];

    const sorted = sortRows({ rows, primaryKey: ['id'], allColumns: ['id', 'name'] });

    expect(sorted.map((row) => row.id)).toEqual([null, 'a', 'b']);
  });

  it('falls back to all columns when there is no primary key', () => {
    const rows = [
      { a: '2', b: '1' },
      { a: '1', b: '9' },
      { a: '1', b: '2' },
    ];

    const sorted = sortRows({ rows, primaryKey: [], allColumns: ['a', 'b'] });

    expect(sorted.map((row) => `${String(row.a)}${String(row.b)}`)).toEqual(['12', '19', '21']);
  });
});
