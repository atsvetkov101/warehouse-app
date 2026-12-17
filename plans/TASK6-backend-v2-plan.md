# План: TASK6 — Бэкенд v2 (несколько складов)

> **Версия: неверсионируемый** · Тип: план работ.
> Задача: [`tasks/TASK6-backend-v2.md`](../tasks/TASK6-backend-v2.md)
> Спецификация: [`specs/v2/`](../specs/v2/README.md)

## Цель

Реализовать на бэкенде поддержку **нескольких складов** по `specs/v2/`: отдельный
остаток товара на каждом складе, перемещение между складами (`transfer`), миграция
данных v1→v2 без потери данных. «Сложное место» (конкурентная выдача со склада,
идемпотентность, сходимость по складам, атомарность перемещения) покрыто
интеграционными тестами T1–T6.

## Входные данные

- [`tasks/TASK6-backend-v2.md`](../tasks/TASK6-backend-v2.md) — постановка.
- [`specs/v2/01-domain.md`](../specs/v2/01-domain.md) — сущности Warehouse/Stock, BR-1…BR-9, C1–C19, T1–T7.
- [`specs/v2/02-api.md`](../specs/v2/02-api.md) — контракты warehouses/stocks/operations/dashboard.
- [`specs/v2/04-database.md`](../specs/v2/04-database.md) — схема, миграции 006–010, транзакции.
- [`specs/v2/05-nfr.md`](../specs/v2/05-nfr.md) — миграция при старте, тесты, DoD.
- Существующий бэкенд v1 (`backend/src/**`) — образцы стиля и контрактов.

## Ключевые решения

1. **Остаток выносится в `stocks`** `(product_id, warehouse_id, quantity, initial_quantity)`,
   `UNIQUE (product_id, warehouse_id)`, `CHECK (quantity >= 0)`. Из `products` удаляются
   `stock_count` / `initial_stock`.
2. **`operations.warehouse_id`** (обязателен) + `target_warehouse_id` (только `transfer`).
   Новый тип `transfer`.
3. **Транзакция операции** — блокировка строки `stocks` `FOR UPDATE`; ленивое создание
   строки (`INSERT … ON CONFLICT DO NOTHING`) перед блокировкой. Для `transfer` —
   блокировка двух строк в детерминированном порядке (по `warehouse_id`), чтобы избежать
   дедлока.
4. **Миграция v1→v2** на старте (umzug, 006–010): создать склад `MAIN`, перенести
   `products.stock_count/initial_stock` в `stocks`, проставить `warehouse_id` у операций,
   затем `NOT NULL` и удаление колонок. Идемпотентно.
5. **Сидеры v2**: 3 склада, распределённые остатки, 20+ операций (включая `transfer`),
   согласованные с BR-2.

## Шаги

### 1. План и фиксация промта
- Создать `plans/TASK6-backend-v2-plan.md` (этот файл).
- Зафиксировать промт в [`PROMPTS.md`](../PROMPTS.md) (сверху).

### 2. Сущности и модель
- Новая `Warehouse` (`warehouses`), новая `Stock` (`stocks`).
- `Product`: убрать `stockCount`/`initialStock`, добавить `@HasMany(Stock)`.
- `Operation`: добавить `warehouseId`, `targetWarehouseId`, связи `warehouse`/`targetWarehouse`.
- `app.module.ts`: зарегистрировать `Warehouse`, `Stock`.

### 3. Миграции 006–010
- `006-create-warehouses`, `007-create-stocks`, `008-alter-operations-add-warehouse`,
  `009-migrate-v1-data-to-v2`, `010-finalize-products-and-operations`.
- Обновить `migrations.registry.ts`.

### 4. Модуль Warehouses
- CRUD (запись — admin), деактивация с `warehouse_not_empty`, `warehouse_taken`.
- `GET /warehouses/:warehouseId/stocks` — остатки по складу.
- Mapper + DTO + агрегаты (`totalStockUnits`, `productCount`).

### 5. Products v2
- `POST /products` — `warehouseId` + `initialStock`, создание `stocks` в транзакции (BR-9).
- `GET /products/:id` — `totalStock`, `stocks[]`, `totals` (в т.ч. transfer in/out).
- `GET /products` — фильтр `warehouseId`, `stockCount` по складу/суммарно, `inStock`.

### 6. Operations v2
- `CreateOperationDto` + `warehouseId`; отдельный `TransferOperationDto`.
- `OperationsService` — транзакция на `stocks` (`FOR UPDATE`), `transfer`.
- `POST /operations/transfer`; журнал с `warehouseId` и `warehouse`/`targetWarehouse`.
- `stock-delta` — дельта для `transfer` (источник/получатель).

### 7. Dashboard v2
- `summary` — `totalWarehouses`, `totalStockUnits` по складам, `outOfStock`, `transfer`.
- `top-issued` / `activity` — фильтр `warehouseId`.

### 8. Сидеры v2
- `005-warehouses` (MAIN/RES/SHOP), `006-stocks` (распределение), переписать
  `004-products` (без остатков) и `007-operations` (+warehouse, +transfer), транзакционно.

### 9. Тесты
- Обновить `helpers` (warehouses/stocks), `global-setup`.
- Обновить существующие интеграционные тесты под v2.
- Новые: `warehouses.test.ts`, `transfer.test.ts` (T5, T6), `stock-consistency` (T1/T2 по парам),
  `operations-concurrency` (T3 со склада), `operations-idempotency` (T4).

### 10. Проверка и документация
- `pnpm build` / `lint` / `typecheck` / `test` — зелёные.
- Обновить `README.md` (публичное поведение v2) и `WORKLOG.md`.

## Критерии готовности (DoD)

- Все методы реализованы согласно `specs/v2/`.
- Миграция v1→v2 применяется при старте идемпотентно и без потери данных.
- Все команды `package.json` (build / start / dev / test / lint / typecheck) проходят.
- «Сложное место» покрыто интеграционными тестами T1–T6.
- `PROMPTS.md` и `WORKLOG.md` обновлены.
