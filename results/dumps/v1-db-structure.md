# Структура БД

> Источник: PostgreSQL · Таблиц: 6

## Таблица `SequelizeMeta`

| Колонка | Тип | NULL | По умолчанию |
| ------- | --- | ---- | ------------ |
| `name` | character varying(255) | NO | — |

**Ограничения:**

- `SequelizeMeta_pkey` (PRIMARY KEY): `PRIMARY KEY (name)`

**Индексы:**

- `SequelizeMeta_pkey`: `CREATE UNIQUE INDEX "SequelizeMeta_pkey" ON public."SequelizeMeta" USING btree (name)`

**Первичный ключ:** `name`

## Таблица `categories`

| Колонка | Тип | NULL | По умолчанию |
| ------- | --- | ---- | ------------ |
| `id` | uuid | NO | — |
| `name` | character varying(64) | NO | — |
| `description` | text | YES | — |
| `created_at` | timestamp with time zone | NO | '2026-12-19 11:54:53.562573+00'::timestamp with time zone |

**Ограничения:**

- `categories_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `categories_name_key` (UNIQUE): `UNIQUE (name)`

**Индексы:**

- `categories_name_key`: `CREATE UNIQUE INDEX categories_name_key ON public.categories USING btree (name)`
- `categories_pkey`: `CREATE UNIQUE INDEX categories_pkey ON public.categories USING btree (id)`

**Первичный ключ:** `id`

## Таблица `operations`

| Колонка | Тип | NULL | По умолчанию |
| ------- | --- | ---- | ------------ |
| `id` | uuid | NO | — |
| `idempotency_key` | uuid | NO | — |
| `type` | character varying(16) | NO | — |
| `product_id` | uuid | NO | — |
| `user_id` | uuid | NO | — |
| `recipient_name` | character varying(128) | YES | — |
| `quantity` | integer(32,0) | NO | — |
| `comment` | text | YES | — |
| `created_at` | timestamp with time zone | NO | '2026-12-19 11:54:53.616361+00'::timestamp with time zone |

**Ограничения:**

- `operations_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `operations_idempotency_key_key` (UNIQUE): `UNIQUE (idempotency_key)`
- `operations_product_id_fkey` (FOREIGN KEY): `FOREIGN KEY (product_id) REFERENCES products(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- `operations_user_id_fkey` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- `chk_operations_quantity_positive` (CHECK): `CHECK ((quantity > 0))`
- `chk_operations_type` (CHECK): `CHECK (((type)::text = ANY ((ARRAY['issue'::character varying, 'return'::character varying, 'restock'::character varying])::text[])))`

**Индексы:**

- `idx_operations_product_created`: `CREATE INDEX idx_operations_product_created ON public.operations USING btree (product_id, created_at)`
- `idx_operations_type_created`: `CREATE INDEX idx_operations_type_created ON public.operations USING btree (type, created_at)`
- `idx_operations_user_created`: `CREATE INDEX idx_operations_user_created ON public.operations USING btree (user_id, created_at)`
- `operations_idempotency_key_key`: `CREATE UNIQUE INDEX operations_idempotency_key_key ON public.operations USING btree (idempotency_key)`
- `operations_pkey`: `CREATE UNIQUE INDEX operations_pkey ON public.operations USING btree (id)`

**Первичный ключ:** `id`

## Таблица `products`

| Колонка | Тип | NULL | По умолчанию |
| ------- | --- | ---- | ------------ |
| `id` | uuid | NO | — |
| `name` | character varying(128) | NO | — |
| `sku` | character varying(64) | YES | — |
| `category_id` | uuid | NO | — |
| `unit` | character varying(16) | NO | — |
| `stock_count` | integer(32,0) | NO | 0 |
| `initial_stock` | integer(32,0) | NO | 0 |
| `is_active` | boolean | NO | true |
| `created_at` | timestamp with time zone | NO | '2026-12-19 11:54:53.581689+00'::timestamp with time zone |
| `updated_at` | timestamp with time zone | NO | '2026-12-19 11:54:53.581689+00'::timestamp with time zone |

**Ограничения:**

- `products_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `products_sku_key` (UNIQUE): `UNIQUE (sku)`
- `products_category_id_fkey` (FOREIGN KEY): `FOREIGN KEY (category_id) REFERENCES categories(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- `chk_products_initial_nonnegative` (CHECK): `CHECK ((initial_stock >= 0))`
- `chk_products_stock_nonnegative` (CHECK): `CHECK ((stock_count >= 0))`

**Индексы:**

- `idx_products_name_lower`: `CREATE INDEX idx_products_name_lower ON public.products USING btree (lower((name)::text))`
- `products_category_id`: `CREATE INDEX products_category_id ON public.products USING btree (category_id)`
- `products_is_active`: `CREATE INDEX products_is_active ON public.products USING btree (is_active)`
- `products_pkey`: `CREATE UNIQUE INDEX products_pkey ON public.products USING btree (id)`
- `products_sku_key`: `CREATE UNIQUE INDEX products_sku_key ON public.products USING btree (sku)`

**Первичный ключ:** `id`

## Таблица `roles`

| Колонка | Тип | NULL | По умолчанию |
| ------- | --- | ---- | ------------ |
| `id` | uuid | NO | — |
| `name` | character varying(32) | NO | — |
| `description` | text | YES | — |
| `created_at` | timestamp with time zone | NO | '2026-12-19 11:54:53.508822+00'::timestamp with time zone |

**Ограничения:**

- `roles_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `roles_name_key` (UNIQUE): `UNIQUE (name)`

**Индексы:**

- `roles_name_key`: `CREATE UNIQUE INDEX roles_name_key ON public.roles USING btree (name)`
- `roles_pkey`: `CREATE UNIQUE INDEX roles_pkey ON public.roles USING btree (id)`

**Первичный ключ:** `id`

## Таблица `users`

| Колонка | Тип | NULL | По умолчанию |
| ------- | --- | ---- | ------------ |
| `id` | uuid | NO | — |
| `username` | character varying(32) | NO | — |
| `password_hash` | character varying(100) | NO | — |
| `display_name` | character varying(64) | NO | — |
| `role_id` | uuid | NO | — |
| `is_active` | boolean | NO | true |
| `created_at` | timestamp with time zone | NO | '2026-12-19 11:54:53.53809+00'::timestamp with time zone |
| `updated_at` | timestamp with time zone | NO | '2026-12-19 11:54:53.53809+00'::timestamp with time zone |

**Ограничения:**

- `users_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `users_username_key` (UNIQUE): `UNIQUE (username)`
- `users_role_id_fkey` (FOREIGN KEY): `FOREIGN KEY (role_id) REFERENCES roles(id) ON UPDATE CASCADE ON DELETE RESTRICT`

**Индексы:**

- `users_pkey`: `CREATE UNIQUE INDEX users_pkey ON public.users USING btree (id)`
- `users_role_id`: `CREATE INDEX users_role_id ON public.users USING btree (role_id)`
- `users_username_key`: `CREATE UNIQUE INDEX users_username_key ON public.users USING btree (username)`

**Первичный ключ:** `id`
