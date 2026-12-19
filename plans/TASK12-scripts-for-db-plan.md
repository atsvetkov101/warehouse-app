# План: TASK12 — скрипты сохранения структуры и данных БД в Markdown

## Цель

Добавить два CLI-скрипта для БД `warehouse` (PostgreSQL):

- **`get-structure`** — вычитывает **структуру** таблиц и сохраняет её в Markdown-файл;
- **`get-data`** — вычитывает **данные** таблиц и сохраняет их в Markdown-файл.

Имя выходного файла передаётся **входным параметром** (аргумент командной строки).
Файлы должны быть **детерминированными** (стабильная сортировка таблиц, колонок,
ограничений, индексов и строк данных), чтобы в дальнейшем служить эталоном для
сравнения структур и данных между версиями/окружениями.

Источник задачи: [`tasks/TASK12-scripts-for-db.md`](../tasks/TASK12-scripts-for-db.md:1).

## Контекст

- Подключение к БД уже реализовано в приложении: строка `DATABASE_URL`
  (по умолчанию `postgres://postgres:postgres@localhost:5432/warehouse`),
  см. [`app.module.ts`](../backend/src/app.module.ts:22) и
  [`global-setup.ts`](../backend/test/global-setup.ts:4).
- Похожие утилиты БД лежат в [`backend/src/database/`](../backend/src/database):
  `run-migrations.ts`, `migration-verify.ts`. Скрипты размещаем там же, чтобы они
  попали в `lint`/`typecheck`/`build` (`backend/src/**`) и в unit-тесты (`*.spec.ts`).
- Схема v2 (таблицы, ограничения, индексы) описана в
  [`specs/v2/04-database.md`](../specs/v2/04-database.md:18).

## Решение (архитектура)

### 1. Модуль чтения/рендеринга — `backend/src/database/db-dump.ts`

Разделяем **чтение** (зависит от БД) и **рендеринг** (чистые функции → тестируемо):

- Типы (plain-структуры):
  - `ColumnInfo { name, type, nullable, default, ordinal }`
  - `ConstraintInfo { name, type, definition }` (`PRIMARY KEY`/`UNIQUE`/`FOREIGN KEY`/`CHECK`)
  - `IndexInfo { name, definition }`
  - `TableStructure { name, columns, constraints, indexes, primaryKey }`
  - `TableData { name, columns, primaryKey, rows }`
- Чтение структуры `readDatabaseStructure(sequelize, options)`:
  - таблицы — `information_schema.tables` (`table_schema='public'`, `BASE TABLE`),
    **все таблицы без исключений, включая служебные `SequelizeMeta`/`SequelizeData`**
    (решение заказчика — дампим всё содержимое схемы `public`);
  - колонки — `information_schema.columns` (`data_type` + длина/точность, `is_nullable`,
    `column_default`), сортировка по `ordinal_position`;
  - ограничения — `pg_constraint` + `pg_get_constraintdef(oid)` (точное определение,
    включая FK-цели), сортировка по типу и имени;
  - индексы — `pg_indexes` (`indexdef`), сортировка по имени;
  - первичный ключ — `pg_index` (`indisprimary`) в порядке `indkey`.
- Рендеринг структуры `buildStructureDocument(tables)` → Markdown (см. формат ниже).
- Чтение данных `readDatabaseData(sequelize, options)`:
  - `SELECT * FROM "<table>"` для каждой таблицы (те же таблицы, что и в структуре);
  - колонки фиксируем в порядке из структуры (`ordinal_position`);
  - строки сортируем **по первичному ключу** (детерминированно), при его отсутствии —
    по всем колонкам (лексикографически).
- Рендеринг данных `buildDataDocument(tables)` → Markdown.
- Оркестраторы с записью файла: `generateStructureDump(sequelize, filePath)` и
  `generateDataDump(sequelize, filePath)` — создают родительский каталог
  (`fs.mkdir(recursive)`), пишут файл (`fs.writeFile`, UTF-8, LF), возвращают счётчики.

### 2. Подключение — `backend/src/database/connection.ts`

- `DEFAULT_DATABASE_URL`, `resolveDatabaseUrl(env)` (`DATABASE_URL` → дефолт),
- `createSequelize(url)` — `new Sequelize({ dialect:'postgres', host, port, username,
  password, database, logging:false })` (парсинг URL как в
  [`app.module.ts`](../backend/src/app.module.ts:38)).
- Для скриптов используем `Sequelize` из пакета `sequelize` (raw-SQL, модели не нужны) —
  без зависимости от `sequelize-typescript`/декораторов.

### 3. CLI-точки входа

- `backend/src/database/get-structure.ts` — аргумент: путь к выходному `.md`;
  подключается, вызывает `generateStructureDump`, печатает результат, закрывает соединение.
- `backend/src/database/get-data.ts` — то же для `generateDataDump`.
- При отсутствии аргумента — печатается usage и `process.exitCode = 1`.
- Ошибки логируются (без вывода env/секретов), код завершения ненулевой.

### 4. Команды

- `backend/package.json`:
  - `"db:structure": "ts-node src/database/get-structure.ts"`
  - `"db:data": "ts-node src/database/get-data.ts"`
- `package.json` (корень) — прокси:
  - `"db:structure": "pnpm --filter @warehouse/backend db:structure"`
  - `"db:data": "pnpm --filter @warehouse/backend db:data"`

Запуск (пример, из корня репозитория):
```bash
pnpm db:structure -- docs/db/structure.md
pnpm db:data -- docs/db/data.md
```
> Путь к выходному файлу — относительно `backend/` (там исполняется `ts-node`).
> После `pnpm build` скрипты доступны и как `node backend/dist/database/get-structure.js <file>`.

## Формат выходных файлов (Markdown)

### Структура

```markdown
# Структура БД

> Источник: PostgreSQL · Таблиц: N

## Таблица `categories`

| Колонка | Тип | NULL | По умолчанию |
| ------- | --- | ---- | ------------ |
| `id`   | uuid                 | NO  | — |
| `name` | character varying(64) | NO  | — |

**Ограничения:**

- `categories_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`

**Индексы:**

- `categories_pkey`: `CREATE UNIQUE INDEX ...`
```

### Данные

```markdown
# Данные БД

> Источник: PostgreSQL · Таблиц: N

## Таблица `categories` — 5 строк

| id | name | description |
| -- | ---- | ----------- |
| ... | Товары | NULL |
```

Правила форматирования значений: `NULL` → `NULL`, булевы → `true`/`false`,
`Date` → ISO, объекты/JSON → `JSON.stringify`, переводы строк → `<br>`,
`|` экранируется как `\|` — чтобы таблица оставалась валидной и стабильной.

## Сортировка (детерминизм)

- Таблицы — по имени (A→Z).
- Колонки — по `ordinal_position`.
- Ограничения — по типу (`CHECK`/`FOREIGN KEY`/`PRIMARY KEY`/`UNIQUE`), затем по имени.
- Индексы — по имени.
- Строки данных — по колонкам первичного ключа; при его отсутствии — по всем колонкам.

## Затрагиваемые файлы

- `backend/src/database/db-dump.ts` — новый модуль (чтение + рендеринг).
- `backend/src/database/connection.ts` — новый хелпер подключения.
- `backend/src/database/get-structure.ts` — новый CLI.
- `backend/src/database/get-data.ts` — новый CLI.
- `backend/src/database/db-dump.spec.ts` — unit-тесты (рендеринг/сортировка/формат).
- `backend/package.json`, `package.json` — команды `db:structure`/`db:data`.
- `README.md` — раздел «Скрипты БД» (команды и назначение).
- `WORKLOG.md`, `PROMPTS.md` — процесс.

## Критерии DoD (применимые)

- [BE] `pnpm --filter @warehouse/backend build|typecheck|lint` — зелёные.
- [BE] `pnpm --filter @warehouse/backend test:unit` — unit-тесты, включая новый
  `db-dump.spec.ts` (сортировка, формат, экранирование).
- [BE] ручная проверка: `pnpm db:structure`/`pnpm db:data` на поднятой БД формируют
  детерминированные файлы (повторный запуск даёт идентичный результат).
- [docs] README актуализирован (команды и назначение скриптов).
- [proc] `PROMPTS.md` и `WORKLOG.md` обновлены; временные дампы — только в `temp/`.
- Раздел 5 (миграция v1→v2) — не применим (схема/миграции не меняются).

## Порядок шагов (с коммитом после каждого)

1. `PROMPTS.md` — промт задачи; этот план.
2. `connection.ts` + `db-dump.ts` (чтение структуры/данных, рендеринг, оркестраторы).
3. CLI `get-structure.ts` и `get-data.ts`.
4. Команды в `backend/package.json` и корневом `package.json`.
5. Unit-тесты `db-dump.spec.ts`.
6. README (раздел «Скрипты БД») + `WORKLOG.md`.
7. DoD-прогон (build/typecheck/lint/unit + ручная проверка на БД).

## Принятые решения (по открытым вопросам)

- **Таблицы:** дампим **все** таблицы схемы `public` (`BASE TABLE`), **включая** служебные
  `SequelizeMeta`/`SequelizeData` — без исключений.
- **Формат:** **Markdown-таблицы** (читаемо в diff); SQL-блоки (`CREATE TABLE`/`INSERT`)
  не используем.
