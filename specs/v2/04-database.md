# 04. База данных — v2

> **Версия спецификации: v2** · Статус: ✅ релиз v2 · Предшественник: [v1](../04-database.md)
> Реестр версий: [`docs/versions.md`](../../docs/versions.md)

**PostgreSQL 16** (Docker-образ `postgres:16-alpine`). ORM — Sequelize 6 +
`sequelize-typescript` + `@nestjs/sequelize`. Миграции и сидеры — `sequelize-cli` (umzug при старте).

Изменения относительно v1: добавлены таблицы `warehouses` и `stocks`; из `products` удалены
`stock_count`/`initial_stock`; в `operations` добавлены `warehouse_id` и `target_warehouse_id`,
расширен `type`. Добавлена **миграция данных v1→v2**.

## Общие соглашения

Без изменений относительно v1: PK — `UUID`; `created_at`/`updated_at timestamptz`;
имена в БД — `snake_case`; ожидаемые конфликты БД перехватываются приложением → 409/404.

## Схема

### roles, users, categories

Без изменений относительно v1 (см. [`v1/04-database.md`](../04-database.md)).

### products — **изменено**

Поля `stock_count` и `initial_stock` **удалены** (перенесены в `stocks`).

| Колонка                     | Тип          | Ограничения                                       |
| --------------------------- | ------------ | ------------------------------------------------- |
| `id`                        | uuid         | PK                                                |
| `name`                      | varchar(128) | NOT NULL, CHECK (char_length BETWEEN 1 AND 128)   |
| `sku`                       | varchar(64)  | NULL, UNIQUE (частичный: `WHERE sku IS NOT NULL`) |
| `category_id`               | uuid         | NOT NULL, FK → categories.id ON DELETE RESTRICT   |
| `unit`                      | varchar(16)  | NOT NULL, CHECK (char_length BETWEEN 1 AND 16)    |
| `is_active`                 | boolean      | NOT NULL DEFAULT true                             |
| `created_at` / `updated_at` | timestamptz  | NOT NULL                                          |

Индексы: `category_id`, выраженный индекс по `LOWER(name)`.

### warehouses — **новая**

| Колонка                     | Тип          | Ограничения                                            |
| --------------------------- | ------------ | ------------------------------------------------------ |
| `id`                        | uuid         | PK                                                     |
| `name`                      | varchar(64)  | NOT NULL, UNIQUE, CHECK (char_length BETWEEN 1 AND 64) |
| `code`                      | varchar(16)  | NOT NULL, UNIQUE, CHECK (char_length BETWEEN 1 AND 16) |
| `address`                   | text         | NULL                                                   |
| `is_active`                 | boolean      | NOT NULL DEFAULT true                                  |
| `created_at` / `updated_at` | timestamptz  | NOT NULL                                               |

### stocks — **новая**

| Колонка                     | Тип         | Ограничения                                                    |
| --------------------------- | ----------- | -------------------------------------------------------------- |
| `id`                        | uuid        | PK                                                             |
| `product_id`                | uuid        | NOT NULL, FK → products.id ON DELETE RESTRICT                  |
| `warehouse_id`              | uuid        | NOT NULL, FK → warehouses.id ON DELETE RESTRICT                |
| `quantity`                  | integer     | NOT NULL DEFAULT 0, **CHECK (quantity >= 0)**                  |
| `initial_quantity`          | integer     | NOT NULL DEFAULT 0, CHECK (initial_quantity >= 0)              |
| `created_at` / `updated_at` | timestamptz | NOT NULL                                                       |

Ограничения и индексы:

- **`UNIQUE (product_id, warehouse_id)`** — одна строка остатка на пару «товар × склад».
- `product_id`, `warehouse_id` — для выборок по товару/складу.

### operations — **изменено**

| Колонка                | Тип          | Ограничения                                                        |
| ---------------------- | ------------ | ------------------------------------------------------------------ |
| `id`                   | uuid         | PK                                                                 |
| `idempotency_key`      | uuid         | NOT NULL, **UNIQUE**                                               |
| `type`                 | varchar(16)  | NOT NULL, CHECK (type IN ('issue','return','restock','transfer'))  |
| `product_id`           | uuid         | NOT NULL, FK → products.id ON DELETE RESTRICT                      |
| `user_id`              | uuid         | NOT NULL, FK → users.id ON DELETE RESTRICT                         |
| `warehouse_id`         | uuid         | NOT NULL, FK → warehouses.id ON DELETE RESTRICT                    |
| `target_warehouse_id`  | uuid         | NULL, FK → warehouses.id ON DELETE RESTRICT                        |
| `recipient_name`       | varchar(128) | NULL                                                               |
| `quantity`             | integer      | NOT NULL, **CHECK (quantity > 0)**                                 |
| `comment`              | text         | NULL                                                               |
| `created_at`           | timestamptz  | NOT NULL DEFAULT now()                                             |

Дополнительные `CHECK`:

- `CHECK ((type = 'transfer') = (target_warehouse_id IS NOT NULL))` — `transfer` ⟺ задан получатель.
- `CHECK (target_warehouse_id IS NULL OR target_warehouse_id <> warehouse_id)` — источник ≠ получатель.

Индексы: `UNIQUE (idempotency_key)`; `(product_id, created_at DESC)`;
`(warehouse_id, created_at DESC)`; `(target_warehouse_id, created_at DESC)`;
`(type, created_at DESC)`.

## Связи (ER)

```mermaid
erDiagram
    ROLE ||--o{ USER : has
    CATEGORY ||--o{ PRODUCT : groups
    PRODUCT ||--o{ STOCK : stored_as
    WAREHOUSE ||--o{ STOCK : holds
    PRODUCT ||--o{ OPERATION : logs
    USER ||--o{ OPERATION : performs
    WAREHOUSE ||--o{ OPERATION : source
    WAREHOUSE ||--o{ OPERATION : target
```

Все FK — `ON DELETE RESTRICT`: нельзя удалить сущность, на которую есть ссылки.

## Транзакция операции

### Обычная операция на складе (issue / return / restock)

```
BEGIN;
  -- 1. Идемпотентность
  SELECT * FROM operations WHERE idempotency_key = :key;
  --    если есть → ROLLBACK, вернуть существующую (200)

  -- 2. Загрузить товар и склад
  SELECT id, is_active FROM products WHERE id = :productId;          -- нет → 404; is_active=false → 409
  SELECT id, is_active FROM warehouses WHERE id = :warehouseId;      -- нет → 404; is_active=false → 409

  -- 3. Заблокировать строку остатка (для issue — конкурентно-чутко)
  SELECT quantity FROM stocks WHERE product_id = :p AND warehouse_id = :w FOR UPDATE;

  -- 4. Для issue: если строки нет или quantity < :qty → ROLLBACK, 409 insufficient_stock

  -- 5. UPSERT строки остатка: quantity = quantity ± :qty (issue: −, return/restock: +)
  --    при создании строки initial_quantity = 0

  -- 6. INSERT INTO operations (…, warehouse_id = :warehouseId, target_warehouse_id = NULL)
  --    UNIQUE-violation на idempotency_key → ROLLBACK, SELECT существующей → 200
COMMIT;
```

### Перемещение (transfer) — две строки остатка

```
BEGIN;
  -- 1. Идемпотентность (как выше)

  -- 2. Загрузить товар, склад-источник, склад-получатель (проверка is_active) → 404/409

  -- 3. Блокировка ДВУХ строк stocks в детерминированном порядке (по warehouse_id),
  --    чтобы избежать дедлока при встречных перемещениях:
  SELECT quantity FROM stocks WHERE (product_id, min(warehouse_id)) FOR UPDATE;
  SELECT quantity FROM stocks WHERE (product_id, max(warehouse_id)) FOR UPDATE;

  -- 4. Если на источнике строки нет или quantity < :qty → ROLLBACK, 409 insufficient_stock

  -- 5. UPDATE stocks SET quantity = quantity - :qty WHERE (p, source);   -- источник
  --    UPSERT stocks (p, target) SET quantity = quantity + :qty;          -- получатель

  -- 6. INSERT INTO operations (type='transfer', warehouse_id=source, target_warehouse_id=target, …)
COMMIT;
```

Ключевые свойства:

- `FOR UPDATE` держит эксклюзивную блокировку строк `stocks` → второй конкурентный запрос
  блокируется и после COMMIT первого видит актуальный остаток (T3, T5, T6).
- `UPDATE stocks` и `INSERT operations` в одном `COMMIT` → BR-2/BR-4 не могут нарушиться
  частичной записью (T2, T5).
- Детерминированный порядок блокировки двух строк устраняет дедлок.
- Идемпотентность — предпроверка + UNIQUE-индекс как последний барьер.

## Миграции

### v1 (уже применены)

`001-create-roles` … `005-create-operations`.

### v2 (новые, обратимая каждая)

| Файл                                | Что делает                                                                                              |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `006-create-warehouses`             | создаёт `warehouses`.                                                                                    |
| `007-create-stocks`                 | создаёт `stocks` (+ FK, `UNIQUE`, `CHECK`, индексы).                                                     |
| `008-alter-operations-add-warehouse`| добавляет `operations.warehouse_id` (NULL), `target_warehouse_id` (NULL), расширяет `CHECK type`, добавляет `CHECK` для transfer и индексы по складам. |
| `009-migrate-v1-data-to-v2`         | **данные:** создать склад по умолчанию, перенести остатки в `stocks`, проставить `warehouse_id` у операций. |
| `010-finalize-products-and-operations` | `operations.warehouse_id` → `NOT NULL`; удалить `products.stock_count`/`initial_stock`.                |

### Миграция данных v1→v2 (`009`)

Идемпотентно (можно применять повторно без дублей):

```
1. Создать склад по умолчанию, если нет:
   INSERT INTO warehouses (id, name, code, is_active)
   VALUES (gen_random_uuid(), 'Основной', 'MAIN', true)
   ON CONFLICT (code) DO NOTHING;
   → default_warehouse_id

2. Перенести остатки товаров (по одному на товар):
   INSERT INTO stocks (id, product_id, warehouse_id, quantity, initial_quantity)
   SELECT gen_random_uuid(), p.id, :default_warehouse_id, p.stock_count, p.initial_stock
   FROM products p
   WHERE NOT EXISTS (SELECT 1 FROM stocks s WHERE s.product_id = p.id);
   -- quantity = stock_count (текущий остаток v1), initial_quantity = initial_stock (снэпшот v1)

3. Привязать существующие операции к складу по умолчанию:
   UPDATE operations SET warehouse_id = :default_warehouse_id WHERE warehouse_id IS NULL;
```

После этого для каждого товара `Σ stocks.quantity = products.stock_count` (BR v1-2),
а журнал операций остаётся ссылкой на товар, пользователя и (теперь) склад по умолчанию.
Каталог (категории, товары) не меняется.

### Обратимость

`down` миграций: `010` восстанавливает колонки `products.stock_count`/`initial_stock`
(значения — сумма остатков по складам товара для `stock_count`, `initial_quantity` склада
по умолчанию для `initial_stock`); `009` — `NO-OP` для данных (обратная денормализация в `010`);
`008`/`007`/`006` — drop колонок/таблиц. Порядок `down` — обратный `up`.

## Механизм проверки миграции (T7)

Отдельно от миграций (детали — [`05-nfr.md`](./05-nfr.md), задача `TASK8-migration-verify-v2.md`):

- **Сценарий развёртывания:** `docker compose up` на v1 → загрузка демо-данных → фиксация
  `pg_dump` → в той же папке запуск v2 → автоматическая миграция → сверка.
- **Сверка (инварианты миграции):**
  - число `products`, `categories`, `operations` до = после;
  - `operations.idempotency_key` до = после (журнал не потерян);
  - для каждого товара `Σ stocks.quantity` (v2) = `products.stock_count` (v1);
  - у всех операций `warehouse_id IS NOT NULL` и указывает на склад по умолчанию.
- Оформляется как интеграционный тест/скрипт, который падает при любом расхождении.

## Сидеры

Сидеры разделены на две группы (реестр — `backend/src/database/migrations.registry.ts`,
раннер — `backend/src/database/run-migrations.ts`).

### Системные (обязательные, не тестовые) — применяются всегда, идемпотентно

- **Склад по умолчанию `MAIN`** («Основной») — нужен приложению: операции и остатки
  привязаны к складу. `ON CONFLICT DO NOTHING` (данные пользователя не перезаписываются).
- **Роли `admin`, `employee`** — нужны RBAC-guard'ам. `ON CONFLICT DO NOTHING`.

Обеспечиваются на любой БД, в том числе после обновления v1→v2.

### Демонстрационные (тестовые) — только на «чистой» БД

Загружаются при `docker compose up` на пустом окружении (миграции → сидеры, идемпотентно — `upsert`):

- **Пользователи:** `admin`/`admin123`, `employee1`/`emp123`, `employee2`/`emp123`.
- **Склады:** дополнительные `RES` «Резервный», `SHOP` «Розничный» (плюс системный `MAIN`).
- **Категории:** 5–6 (как в v1).
- **Товары:** 50+.
- **Остатки (`stocks`):** распределены по складам; `initial_quantity` согласован с
  созданием, `quantity` рассчитан по BR-2.
- **Операции:** 20+ (issue/return/restock/**transfer**), согласованы с остатками —
  сидер обновляет `stocks` транзакционно, чтобы после загрузки BR-2 выполнялся по всем парам.

**«Чистая» БД** — нет строк в пользовательских таблицах `users`, `categories`,
`products`, `operations`. Если данные уже есть (например, БД, обновлённая с v1),
демо-сидеры **пропускаются**, чтобы не заливать тестовые данные в систему пользователя
и не повреждать его данные.

## Персистентность и перезапуск

- Данные в Docker-volume (`pgdata`) → переживают перезапуск.
- При повторном `up` миграции не дублируются (`SequelizeMeta`), сидеры идемпотентны.
- Миграция v1→v2 (`009`) идемпотентна → безопасна при повторном старте.
