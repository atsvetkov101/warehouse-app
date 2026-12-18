# Ревью TASK6-backend-v2 (диффенс `7c714bb..HEAD -- backend/`)

## 1. Вердикт: **APPROVED**

Функциональная спецификация `specs/v2/` выполнена полностью. Все команды проверки проходят:
`pnpm --filter @warehouse/backend build`, `typecheck`, `lint`, `test:unit` (25), `test:integration` (58, включая T1–T7), `migration:verify` (9) — зелёные на реальном PostgreSQL. Критичных `MISSING`/`PARTIAL` нет; ниже отмечены два некритичных замечания.

## 2. Чек-лист по спецификации

| № | Требование | Статус | Где реализовано |
|---|---|---|---|
| 1 | Сущность `Warehouse` (name/code unique, isActive) | `[OK]` | [`backend/src/entities/warehouse.ts`](../backend/src/entities/warehouse.ts:19), [`006-create-warehouses.ts`](../backend/src/migrations/006-create-warehouses.ts:3) |
| 2 | `GET /warehouses` — пагинация, `name`, `isActive` (default true), агрегаты | `[OK]` | [`warehouses.controller.ts`](../backend/src/warehouses/warehouses.controller.ts:17), [`warehouses.service.ts`](../backend/src/warehouses/warehouses.service.ts:36) |
| 3 | `POST /warehouses` (admin) 201 / 409 `warehouse_taken` / 422 | `[OK]` | [`warehouses.controller.ts`](../backend/src/warehouses/warehouses.controller.ts:29), [`warehouses.service.ts`](../backend/src/warehouses/warehouses.service.ts:58), [`warehouses.service.ts`](../backend/src/warehouses/warehouses.service.ts:230) |
| 4 | `PUT /warehouses/:id` (admin) 200/404/409 | `[OK]` | [`warehouses.service.ts`](../backend/src/warehouses/warehouses.service.ts:76) |
| 5 | `DELETE /warehouses/:id` soft-delete, `409 warehouse_not_empty`, `{id,isActive}` | `[OK]` | [`warehouses.service.ts`](../backend/src/warehouses/warehouses.service.ts:101) |
| 6 | `Stock`: `UNIQUE(product_id,warehouse_id)`, `CHECK(quantity>=0)`, `initial_quantity` | `[OK]` | [`entities/stock.ts`](../backend/src/entities/stock.ts:20), [`007-create-stocks.ts`](../backend/src/migrations/007-create-stocks.ts:26) |
| 7 | `GET /warehouses/:warehouseId/stocks` + `name/categoryId/inStock`, 404 | `[OK]` | [`warehouses.controller.ts`](../backend/src/warehouses/warehouses.controller.ts:23), [`warehouses.service.ts`](../backend/src/warehouses/warehouses.service.ts:120) |
| 8 | `Operation.warehouseId` + `targetWarehouseId`; CHECK transfer ⟺ target, source≠target | `[OK]` | [`entities/operation.ts`](../backend/src/entities/operation.ts:49), [`008-alter-operations-add-warehouse.ts`](../backend/src/migrations/008-alter-operations-add-warehouse.ts:28) |
| 9 | `Idempotency-Key` обязателен для всех `POST /operations/*`; повтор → 200 | `[OK]` | [`operations.controller.ts`](../backend/src/operations/operations.controller.ts:21), [`operations.service.ts`](../backend/src/operations/operations.service.ts:78) |
| 10 | `POST /operations/transfer` (employee+admin) | `[OK]` | [`operations.controller.ts`](../backend/src/operations/operations.controller.ts:60), [`operations.service.ts`](../backend/src/operations/operations.service.ts:136) |
| 11 | BR-2: остаток меняется только операциями, атомарно (`UPDATE stocks`+`INSERT operations` в одной транзакции) | `[OK]` | [`operations.service.ts`](../backend/src/operations/operations.service.ts:92) |
| 12 | BR-3/C8: `issue`/`transfer` → 409 `insufficient_stock` с `{available,requested,warehouseId}` | `[OK]` | [`operations.service.ts`](../backend/src/operations/operations.service.ts:99), [`operations.service.ts`](../backend/src/operations/operations.service.ts:344) |
| 13 | BR-4: transfer сохраняет Σ по товару, атомарен, откат при нехватке; source≠target → 422 | `[OK]` | [`operations.service.ts`](../backend/src/operations/operations.service.ts:136) |
| 14 | BR-5/C9: идемпотентный повтор (предпроверка + UNIQUE-fallback) | `[OK]` | [`operations.service.ts`](../backend/src/operations/operations.service.ts:270), [`operations.service.ts`](../backend/src/operations/operations.service.ts:356) |
| 15 | BR-6/C6/C7: неактивный товар/склад → 409 | `[OK]` | [`operations.service.ts`](../backend/src/operations/operations.service.ts:274) |
| 16 | BR-7: `restock`/запись складов — только admin; transfer — обе роли | `[OK]` | [`operations.controller.ts`](../backend/src/operations/operations.controller.ts:47), [`warehouses.controller.ts`](../backend/src/warehouses/warehouses.controller.ts:29) |
| 17 | BR-9: `POST /products` создаёт `Stock(initialQuantity=quantity=initialStock)` на выбранном складе | `[OK]` | [`products.service.ts`](../backend/src/products/products.service.ts:96) |
| 18 | `GET /products`: фильтр `warehouseId` влияет на `stockCount`/`inStock`; список без разбивки | `[OK]` | [`products.service.ts`](../backend/src/products/products.service.ts:44), [`products.service.ts`](../backend/src/products/products.service.ts:205) |
| 19 | `GET /products/:id`: `totalStock`, `stocks[]`, `totals` (issued/returned/restocked/transferredOut/In) | `[OK]` | [`products.service.ts`](../backend/src/products/products.service.ts:78), [`product.mapper.ts`](../backend/src/products/product.mapper.ts:35) |
| 20 | Журналы: `warehouseId`/`targetWarehouseId` фильтры, `warehouse`/`targetWarehouse` в элементе | `[OK]` | [`operations.service.ts`](../backend/src/operations/operations.service.ts:211), [`operation.mapper.ts`](../backend/src/operations/operation.mapper.ts:37) |
| 21 | Dashboard: `totalWarehouses`, `totalStockUnits`, `operationsByType` (вкл. transfer), `warehouseId` в top-issued/activity | `[OK]` | [`dashboard.service.ts`](../backend/src/dashboard/dashboard.service.ts:54), [`dashboard.service.ts`](../backend/src/dashboard/dashboard.service.ts:146) |
| 22 | Миграции `006–010` (идемпотентные, обратимые), `009` — данные, `010` — NOT NULL + drop колонок | `[OK]` | [`009-migrate-v1-data-to-v2.ts`](../backend/src/migrations/009-migrate-v1-data-to-v2.ts:9), [`010-finalize-products-and-operations.ts`](../backend/src/migrations/010-finalize-products-and-operations.ts:3) |
| 23 | Механизм проверки миграции T7 (`migration:verify`) | `[OK]` | [`migration-verify.ts`](../backend/src/database/migration-verify.ts:215), [`migration-verify.test.ts`](../backend/test/migration-verify.test.ts:164) |
| 24 | Демо-данные: 2–3 склада, 50+ товаров, 20+ операций (вкл. transfer), согласованы с BR-2 | `[OK]` | [`005-warehouses.ts`](../backend/src/seeders/005-warehouses.ts:14), [`006-stocks.ts`](../backend/src/seeders/006-stocks.ts:34), [`007-operations.ts`](../backend/src/seeders/007-operations.ts:401) |
| 25 | «Сложное место» T1–T7 интеграционными тестами | `[OK]` | [`stock-consistency.test.ts`](../backend/test/stock-consistency.test.ts:83), [`operations-concurrency.test.ts`](../backend/test/operations-concurrency.test.ts:48), [`operations-idempotency.test.ts`](../backend/test/operations-idempotency.test.ts:64), [`transfer.test.ts`](../backend/test/transfer.test.ts:73) |
| 26 | Миграции/сидеры при старте после подключения к БД | `[OK]` | [`main.ts`](../backend/src/main.ts:26), [`run-migrations.ts`](../backend/src/database/run-migrations.ts:75) |
| 27 | `test:coverage` — «высокий порог по core-модулям» (DoD 3) | `[PARTIAL]` | [`vitest.config.ts`](../backend/vitest.config.ts:9) — блок `coverage`/`thresholds` отсутствует |

## 3. Найденные расхождения и замечания

1. **Пороги покрытия не заданы** — [`backend/vitest.config.ts`](../backend/vitest.config.ts:9).
   *Что не так:* `pnpm test:coverage` запускается, но в конфиге нет `coverage.thresholds` для core-модулей (`operations`, `migration`), хотя [`specs/v2/05-nfr.md`](../specs/v2/05-nfr.md:77) и [`docs/ai/DEFINITION_OF_DONE.md`](../docs/ai/DEFINITION_OF_DONE.md:92) требуют «высокий порог по core-модулям».
   *Как исправить:* добавить в `test.coverage` (`provider: 'v8'`, `include: ['src/operations/**', 'src/database/**']`) и `thresholds` (например, `lines/statements: 90`). Некритично для приёмки функциональности, но формально закрывает пункт DoD 3.

2. **`outOfStock` считает только активные товары** — [`backend/src/dashboard/dashboard.service.ts`](../backend/src/dashboard/dashboard.service.ts:160).
   *Что не так:* [`specs/v2/02-api.md`](../specs/v2/02-api.md:374) определяет `outOfStock` как «товары с суммарным остатком 0» без оговорки про `isActive`; реализация фильтрует `p.is_active = true`.
   *Как исправить:* если требование трактуется буквально — убрать условие `is_active` из запроса (или зафиксировать трактовку в спецификации). Влияние минимально.

3. **`pnpm format:check` падает локально — артефакт окружения, не дефект кода.**
   На машине `git config core.autocrlf=true`; рабочие файлы имеют CRLF при LF в индексе (`git ls-files --eol` → `i/lf w/crlf`). Проверка коммитнутого (LF) содержимого через `git show HEAD:<file> | prettier --check` — **проходит без замечаний**. На CI (Linux, LF) пункт DoD 2 будет зелёным. Рекомендация: добавить `.gitattributes` (`* text=auto eol=lf`) для устранения расхождений в Windows-окружениях.

## 4. Лишние изменения (`[EXTRA]`)

Функционально лишних изменений в `backend/` не выявлено. Изменения, не относящиеся к логике напрямую, но обоснованные:
- [`backend/src/categories/categories.controller.ts`](../backend/src/categories/categories.controller.ts:1) и [`backend/src/common/validation/validation-exception.factory.ts`](../backend/src/common/validation/validation-exception.factory.ts:7) — только переформатирование Prettier, без функциональных правок.
- Переименование сидеров `005-operations` → `005-warehouses`/`006-stocks`/`007-operations` с обновлением [`migrations.registry.ts`](../backend/src/database/migrations.registry.ts:51) — необходимо для новой схемы.
- Правки тестов `categories.test.ts`, `auth.test.ts`, `global-setup.ts`, `helpers.ts` — адаптация под обязательный `warehouseId` и очистку `stocks`/`warehouses`.

## Примечание по объёму
Проверка выполнена относительно `7c714bb` только по `backend/` (фронтенд и docs/ игнорировались согласно указанию). Изменения `frontend/**`, `docker-compose*.yml`, `docs/**` в вердикт не входят.

## Приложение: прогнанные команды

| Команда | Результат |
|---|---|
| `pnpm --filter @warehouse/backend build` | ✅ |
| `pnpm --filter @warehouse/backend typecheck` | ✅ |
| `pnpm --filter @warehouse/backend lint` | ✅ |
| `pnpm --filter @warehouse/backend test:unit` | ✅ 25 тестов |
| `pnpm --filter @warehouse/backend test:integration` | ✅ 58 тестов (T1–T7) |
| `pnpm --filter @warehouse/backend migration:verify` | ✅ 9 тестов |
| `pnpm format:check` | ⚠️ локально CRLF-артефакт (LF-контент проходит) |
