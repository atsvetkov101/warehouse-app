# 04. База данных

> **Версия спецификации: v1** · Статус: ✅ релиз v1 · Преемник: [v2](./v2/README.md)
> Реестр версий: [`docs/versions.md`](../docs/versions.md)

**PostgreSQL 16** (Docker-образ `postgres:16-alpine`). ORM — Sequelize 6 +
`sequelize-typescript` + `@nestjs/sequelize`. Миграции и сидеры — `sequelize-cli`.

## Общие соглашения

- PK всех таблиц — `UUID` (Sequelize `UUID`, `UUIDV4`), генерируется приложением.
- Все таблицы имеют `created_at timestamptz NOT NULL DEFAULT now()`; таблицы,
  которые редактируются, — также `updated_at` (Sequelize `timestamps: true`).
- Имена таблиц и колонок в БД — `snake_case` (Sequelize `underscored: true`).
- Смягчение ошибок БД приложением: ожидаемые конфликты (UNIQUE/CHECK/FK) перехватываются
  и превращаются в 409/404 (см. C-инварианты в 01-domain).

## Схема

### roles

| Колонка       | Тип         | Ограничения            |
| ------------- | ----------- | ---------------------- |
| `id`          | uuid        | PK                     |
| `name`        | varchar(32) | NOT NULL, UNIQUE       |
| `description` | text        | NULL                   |
| `created_at`  | timestamptz | NOT NULL DEFAULT now() |

Сидер создаёт ровно две роли: `admin`, `employee`.

### users

| Колонка                     | Тип          | Ограничения                                            |
| --------------------------- | ------------ | ------------------------------------------------------ |
| `id`                        | uuid         | PK                                                     |
| `username`                  | varchar(32)  | NOT NULL, UNIQUE, CHECK (char_length BETWEEN 3 AND 32) |
| `password_hash`             | varchar(100) | NOT NULL                                               |
| `display_name`              | varchar(64)  | NOT NULL                                               |
| `role_id`                   | uuid         | NOT NULL, FK → roles.id ON DELETE RESTRICT             |
| `is_active`                 | boolean      | NOT NULL DEFAULT true                                  |
| `created_at` / `updated_at` | timestamptz  | NOT NULL                                               |

Индексы: `role_id`.

### categories

| Колонка       | Тип         | Ограничения                                            |
| ------------- | ----------- | ------------------------------------------------------ |
| `id`          | uuid        | PK                                                     |
| `name`        | varchar(64) | NOT NULL, UNIQUE, CHECK (char_length BETWEEN 1 AND 64) |
| `description` | text        | NULL                                                   |
| `created_at`  | timestamptz | NOT NULL DEFAULT now()                                 |

### products

| Колонка                     | Тип          | Ограничения                                       |
| --------------------------- | ------------ | ------------------------------------------------- |
| `id`                        | uuid         | PK                                                |
| `name`                      | varchar(128) | NOT NULL, CHECK (char_length BETWEEN 1 AND 128)   |
| `sku`                       | varchar(64)  | NULL, UNIQUE (частичный: `WHERE sku IS NOT NULL`) |
| `category_id`               | uuid         | NOT NULL, FK → categories.id ON DELETE RESTRICT   |
| `unit`                      | varchar(16)  | NOT NULL, CHECK (char_length BETWEEN 1 AND 16)    |
| `stock_count`               | integer      | NOT NULL DEFAULT 0, **CHECK (stock_count >= 0)**  |
| `initial_stock`             | integer      | NOT NULL DEFAULT 0, CHECK (initial_stock >= 0)    |
| `is_active`                 | boolean      | NOT NULL DEFAULT true                             |
| `created_at` / `updated_at` | timestamptz  | NOT NULL                                          |

Индексы: `category_id`, `name` (для поиска — `citext` или `CREATE INDEX … ON products
(LOWER(name))`), частичный `is_active = true`.

> Поиск по названию case-insensitive: либо колонка `name citext`, либо выраженный индекс
> `ON products (LOWER(name) text_pattern_ops)`. Решается на этапе реализации; в v1 —
> выраженный индекс по `LOWER(name)`.

### operations

| Колонка           | Тип          | Ограничения                                            |
| ----------------- | ------------ | ------------------------------------------------------ |
| `id`              | uuid         | PK                                                     |
| `idempotency_key` | uuid         | NOT NULL, **UNIQUE**                                   |
| `type`            | varchar(16)  | NOT NULL, CHECK (type IN ('issue','return','restock')) |
| `product_id`      | uuid         | NOT NULL, FK → products.id ON DELETE RESTRICT          |
| `user_id`         | uuid         | NOT NULL, FK → users.id ON DELETE RESTRICT             |
| `recipient_name`  | varchar(128) | NULL                                                   |
| `quantity`        | integer      | NOT NULL, **CHECK (quantity > 0)**                     |
| `comment`         | text         | NULL                                                   |
| `created_at`      | timestamptz  | NOT NULL DEFAULT now()                                 |

Индексы:

- `UNIQUE (idempotency_key)`
- `(product_id, created_at DESC)` — журнал по товару
- `(user_id, created_at DESC)` — операции пользователя
- `(type, created_at DESC)` — дашборд/фильтры

## Связи (ER)

```
roles 1 ──── N users
categories 1 ──── N products
products 1 ──── N operations
users 1 ──── N operations
```

Все FK — `ON DELETE RESTRICT`: нельзя удалить сущность, на которую есть ссылки
(категория с товарами, товар с операциями, роль с пользователями, пользователь с операциями).

## Транзакция операции (ядро «сложного места»)

Сервис операций (`issue` / `return` / `restock`) выполняет в **одной транзакции**
с `isolationLevel: SERIALIZABLE` не требуется — достаточно `READ COMMITTED` + явной блокировки:

```
BEGIN;
  -- 1. Идемпотентность: есть ли операция с этим key?
  SELECT * FROM operations WHERE idempotency_key = :key;
  --    если есть → ROLLBACK, вернуть существующую (200)

  -- 2. Загрузить товар с блокировкой (только для issue — конкурентно-чутко;
  --    для return/restock блокировка не обязательна, но оставляем для единообразия)
  SELECT id, stock_count, is_active FROM products WHERE id = :productId FOR UPDATE;
  --    если нет → ROLLBACK, 404
  --    если is_active = false → ROLLBACK, 409 product_inactive

  -- 3. Для issue: если stock_count < :quantity → ROLLBACK, 409 insufficient_stock

  -- 4. UPDATE products SET stock_count = stock_count ± :quantity, updated_at = now()
  --                         WHERE id = :productId;

  -- 5. INSERT INTO operations (id, idempotency_key, type, product_id, user_id,
  --                            recipient_name, quantity, comment) VALUES (…);
  --    если UNIQUE-violation на idempotency_key (гонка двух одинаковых ключей) →
  --    ROLLBACK, SELECT существующей → 200

COMMIT;
```

Ключевые свойства:

- `FOR UPDATE` держит эксклюзивную блокировку строки товара на время транзакции →
  второй конкурентный `issue` блокируется, после COMMIT первого видит актуальный остаток
  (T3, модель поведения в 01-domain).
- `UPDATE` и `INSERT` в одном `COMMIT` → BR-2 (сходимость) не может нарушиться частичной
  записью (T1).
- Идемпотентность решена **двумя** механизмами: предпроверка (шаг 1) и UNIQUE-индекс
  (шаг 5) как последний барьер при гонке двух идентичных ключей.

## Миграции

`sequelize-cli`, файлы в `backend/src/migrations/`, имя `NNN-description.js`
(или `.ts` через загрузчик). Порядок:

1. `001-create-roles` — таблица `roles`.
2. `002-create-users` — таблица `users` + FK на roles.
3. `003-create-categories` — таблица `categories`.
4. `004-create-products` — таблица `products` + FK + CHECK + индексы.
5. `005-create-operations` — таблица `operations` + FK + CHECK + UNIQUE + индексы.

Каждая миграция — **обратимая** (`up`/`down`).

## Сидеры (демо-данные)

`sequelize-cli` seeders в `backend/src/seeders/`. Загружаются при `docker compose up`
(через entrypoint бэкенда: миграции → сидеры, идемпотентно — `upsert`).

Состав (согласно TASK1/TASK2):

- **Роли:** `admin`, `employee`.
- **Пользователи:** 1 администратор (`admin` / `admin123`), 2 сотрудника
  (`employee1` / `emp123`, `employee2` / `emp123`).
- **Категории:** 5–6 (Крепёж, Электроинструмент, Расходники, Измерительные, Безопасность, Прочее).
- **Товары:** 50+ (распределены по категориям, разные `initialStock`, у части `sku`).
- **Операции:** 20+ (смесь `issue` / `return` / `restock`, разные пользователи,
  согласованные с остатками — сидер считает `stock_count` по формуле BR-2 при создании,
  чтобы демо-данные сразу были консистентными).

> Важно: сидер операций должен обновлять `stock_count` товаров транзакционно
> (аналогично сервису операций), чтобы после загрузки `BR-2` выполнялся для каждого товара.

## Персистентность и перезапуск

- Данные хранятся в Docker-volume (`pgdata`) → переживают `docker compose restart`
  и перезапуск контейнера (требование README).
- При повторном `up` миграции не дублируются (sequelize-cli отслеживает применённые
  в таблице `SequelizeMeta`), сидеры идемпотентны (`upsert` по естественным ключам).

## Бэкап и восстановление (v1)

- В v1 — только volume + `pg_dump` по расписанию не требуется (достаточно volume).
- Для проверки миграции v1→v2 (T5) предусмотрен сценарий: `pg_dump` из v1 →
  запуск v2 → миграции → сверка строк.
