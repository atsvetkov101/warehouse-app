# Сравнение БД при переходе v1 → v2 (TASK13)

Отчёт о сравнении структуры и данных БД `warehouse` до и после обновления
`atsvetkov2020/warehouse-backend:v1` → `:v2` на «боевых» данных, введённых вручную
через фронтенд. Задача: [`tasks/TASK13-compare-v1-v2.md`](../tasks/TASK13-compare-v1-v2.md:1),
план: [`plans/TASK13-compare-v1-v2-plan.md`](../plans/TASK13-compare-v1-v2-plan.md:1).

## Методика

1. Чистое окружение: `docker compose -f docker-compose.yml.v1 down -v` (том `pgdata` удалён).
2. Поднят v1: `docker compose -f docker-compose.yml.v1 up -d` (образы
   [`docker-compose.yml.v1`](../docker-compose.yml.v1:1)); миграции `001`–`005` и сидеры v1.
3. Данные внесены вручную через фронтенд v1 (`http://localhost:8080`).
4. Сняты дампы v1 скриптами `db:structure` / `db:data` (см. TASK12).
5. v1 остановлен **без** `-v` (`docker compose -f docker-compose.yml.v1 down`) — том сохранён.
6. Поднят v2 ([`docker-compose.yml.v2`](../docker-compose.yml.v2:1)); при старте применены
   миграции `006`–`010`, в логе — `Existing data detected — demo seeders skipped (required data ensured)`.
7. Сняты дампы v2 теми же скриптами.

Артефакты (копии дампов): [`results/dumps/v1-db-structure.md`](./dumps/v1-db-structure.md:1),
[`results/dumps/v1-db-data.md`](./dumps/v1-db-data.md:1),
[`results/dumps/v2-db-structure.md`](./dumps/v2-db-structure.md:1),
[`results/dumps/v2-db-data.md`](./dumps/v2-db-data.md:1).

## Структура БД

| Показатель     | v1 | v2 |
| -------------- | -- | -- |
| Таблиц         | 6  | 9  |
| Новые таблицы  | —  | `warehouses`, `stocks`, `SequelizeData` |
| Без изменений  | `categories`, `roles`, `users`, `SequelizeMeta` | те же |

**Изменённые таблицы:**

- `products` — **удалены** колонки `stock_count`, `initial_stock` и CHECK-и
  `chk_products_stock_nonnegative`, `chk_products_initial_nonnegative` (остаток вынесен в `stocks`).
  Остальные колонки (`id`, `name`, `sku`, `category_id`, `unit`, `is_active`, `created_at`,
  `updated_at`) и ограничения/индексы сохранены.
- `operations` — **добавлены** `warehouse_id` (`uuid`, NOT NULL) и `target_warehouse_id`
  (`uuid`, NULL); новые FK на `warehouses`; CHECK-и `chk_operations_transfer_distinct`,
  `chk_operations_transfer_target`; CHECK `chk_operations_type` расширен значением `transfer`;
  добавлены индексы `idx_operations_warehouse_created`, `idx_operations_target_warehouse_created`.

**Новые таблицы:**

- `warehouses` — `(id, name, code, address, is_active, created_at, updated_at)`,
  UNIQUE `code`/`name`, CHECK длины `name`/`code`.
- `stocks` — `(id, product_id, warehouse_id, quantity, initial_quantity, created_at, updated_at)`,
  UNIQUE `(product_id, warehouse_id)`, FK на `products`/`warehouses`, CHECK неотрицательности.
- `SequelizeData` — служебная таблица учёта сидеров (в v1 отсутствовала).

## Данные

| Таблица         | v1 (строк) | v2 (строк) | Комментарий |
| --------------- | ---------- | ---------- | ----------- |
| `SequelizeMeta` | 10 | 15 | +5 имён миграций `006`–`010` (ожидаемо) |
| `SequelizeData` | — | 2 | новая служебная таблица сидеров |
| `categories`    | 7 | 7 | идентично (включая пользовательскую «Моя новая категория») |
| `operations`    | 27 | 27 | идентично + проставлен `warehouse_id` |
| `products`     | 54 | 54 | идентично (без `stock_count`/`initial_stock`) |
| `roles`         | 2 | 2 | идентично |
| `users`         | 3 | 3 | идентично |
| `stocks`        | — | 54 | по одной строке на товар (склад `MAIN`) |
| `warehouses`    | — | 1 | `MAIN` «Основной» (склад по умолчанию) |
| **Всего строк** | **103** | **165** | +62 = 5 (Meta) + 2 (Data) + 54 (stocks) + 1 (warehouses) |

## Проверка инвариантов переноса

- **Сохранность каталога и журнала:** `categories` 7 = 7, `products` 54 = 54,
  `operations` 27 = 27, `users` 3 = 3, `roles` 2 = 2 — ничего не потеряно и не продублировано.
- **Целостность журнала:** множество `operations.idempotency_key` до = после (все 27 ключей
  совпадают, включая 4 операции, введённые вручную).
- **Остаток вынесен на склад:** `Σ stocks.quantity` по каждому товару = `products.stock_count`
  (v1). Проверено по всем 54 товарам (напр. `…0001`: 23 = 23; `…0004`: 53 = 53;
  `…0011`: 10 = 10; `…000d`: 0 = 0).
- **Начальный остаток сохранён:** `stocks.initial_quantity` (склад `MAIN`) = `products.initial_stock`
  (v1) для всех товаров (напр. `…0002`: 14 = 14; `…000c`: 84 = 84).
- **Все операции привязаны к складу:** `operations.warehouse_id IS NOT NULL` и равен
  `419e0a99-…` (склад `MAIN`) для всех 27 строк; `target_warehouse_id` = NULL (переносов не было).
- **Пользовательские данные сохранены:** категория «Моя новая категория» (`64a843b7-…`) и
  4 операции пользователя (2 `issue`, 1 `return`, 1 `restock`) присутствуют в v2 с привязкой к `MAIN`.
- **Демо-данные не подмешаны:** число `products`/`categories`/`users` не изменилось —
  подтверждает, что при запуске над существующей БД демо-сидеры не выполнялись (TASK11).

## Вывод

Переход v1 → v2 на реальных данных прошёл корректно:

- схема расширена предсказуемо (`warehouses`, `stocks`, `operations.warehouse_id`/`target_warehouse_id`);
  остаток перенесён из `products` в `stocks`, старые колонки удалены;
- данные **не потеряны**: каталог, журнал, пользователи, роли и введённые вручную данные
  сохранены; остатки v1 сходятся со `stocks` на складе `MAIN`;
- обязательный склад `MAIN` обеспечен идемпотентно, демо-данные повторно не залиты.

Расхождений, требующих исправления, не обнаружено. Дампы детерминированы и пригодны для
повторных сравнений.
