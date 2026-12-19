# План TASK14 — баг дашборда: «Сумма остатков» / «Нет в наличии»

Задача: [`tasks/TASK14-bug-dashboard1.md`](../tasks/TASK14-bug-dashboard1.md:1).

## Цель

Устранить расхождение показателей дашборда **«Сумма остатков»** и **«Нет в наличии»**,
возникшее после перехода v1 → v2, и обеспечить согласованность сводки с остальным
дашбордом (разрез по складу).

## Контекст и воспроизведение (факты)

**Как считались показатели в v1** ([`dashboard.service.ts`](../backend/src/dashboard/dashboard.service.ts:54), версия до v2):

- `totalStockUnits = SUM(products.stock_count)` — по всем товарам (один склад);
- `outOfStock = COUNT(products WHERE stock_count = 0 AND is_active = true)`.

**Как считаются в v2** (текущий код):

- `totalStockUnits = SUM(stocks.quantity)` — по **всем складам**;
- `outOfStock` — активные товары без положительного остатка **по всем складам**
  ([`countOutOfStock()`](../backend/src/dashboard/dashboard.service.ts:160)).

**Проверка на «боевом» стенде (обновление v1→v2 с сохранением данных, том TASK13).**
Запрос к живому v2 backend:

```json
GET /api/dashboard/summary
{ "totalProducts":54, "activeProducts":54, "totalWarehouses":1,
  "totalStockUnits":2255, "outOfStock":4,
  "operationsByType": {"issue":17,"return":4,"restock":6,"transfer":0} }
```

Прямой запрос к БД подтверждает: `SUM(stocks.quantity)=2255`, товаров без остатка — 4,
склад один (`MAIN`). Это **в точности** значения v1 (`Σ stock_count = 2255`,
`outOfStock = 4`). То есть **при обновлении с сохранением данных цифры не меняются** —
миграция `009` переносит `stock_count → stocks.quantity` по каждому товару (подтверждено
и в [`results/compare-v1-v2.md`](../results/compare-v1-v2.md:67)).

**Где расхождение действительно возникает — при нескольких складах.**
Сводка всегда суммирует по всем складам и **не учитывает активный склад**, тогда как
«Топ выдачи» и «Лента активности» — с разрезом по складу (`warehouseId`):

- backend: [`summary()`](../backend/src/dashboard/dashboard.controller.ts:15) не принимает `warehouseId`,
  а [`topIssued()`](../backend/src/dashboard/dashboard.controller.ts:21)/[`activity()`](../backend/src/dashboard/dashboard.controller.ts:27) принимают;
- frontend: [`useDashboardSummary()`](../frontend/src/hooks/use-dashboard.ts:6) не передаёт склад,
  а [`useTopIssued`](../frontend/src/hooks/use-dashboard.ts:13)/[`useActivity`](../frontend/src/hooks/use-dashboard.ts:20) — передают;
- [`dashboardApi.summary()`](../frontend/src/api/endpoints.ts:192) не принимает `warehouseId`.

На свежих демо-данных v2 (склады `MAIN`/`RES`/`SHOP`,
[`006-stocks.ts`](../backend/src/seeders/006-stocks.ts:34)) сводка даёт
`totalStockUnits ≈ 3842`, `outOfStock = 0` (остаток на `MAIN` всегда ≥ 10),
против v1-демо `2205` / `4`. При выборе конкретного склада карточки не реагируют —
пользователь видит «другие цифры», не соответствующие выбранному складу.

## Корневая причина

`GET /api/dashboard/summary` игнорирует активный склад: `totalStockUnits` и `outOfStock`
считаются глобально (по всем складам), в отличие от остального дашборда и требования
«дашборд с разрезом по складу» ([`README.md`](../README.md:36), [`specs/v2/PROJECT.md`](../specs/v2/PROJECT.md:62)).
Карточки-сводка выпадают из общей логики выбора склада.

## Предлагаемое исправление

### Backend

- Добавить `DashboardSummaryQueryDto` с опциональным `warehouseId` (uuid).
- [`summary(query)`](../backend/src/dashboard/dashboard.service.ts:54):
  - при заданном `warehouseId` — `totalStockUnits = SUM(stocks.quantity WHERE warehouse_id = :id)`,
    `outOfStock` — активные товары без положительного остатка **на этом складе**;
  - без `warehouseId` — текущее глобальное поведение (по всем складам).
  - `totalProducts`/`activeProducts`/`totalWarehouses`/`operationsByType` — без изменений (глобальные).
- Контроллер: `@Query() query: DashboardSummaryQueryDto`.

### Frontend

- [`dashboardApi.summary(warehouseId?)`](../frontend/src/api/endpoints.ts:192) — прокинуть `warehouseId` в query.
- [`useDashboardSummary(warehouseId?)`](../frontend/src/hooks/use-dashboard.ts:6) + ключ кэша с `warehouseId`.
- [`queryKeys.dashboardSummary(warehouseId?)`](../frontend/src/hooks/query-keys.ts:21).
- [`dashboard-page.tsx`](../frontend/src/pages/dashboard-page.tsx:32): передать `warehouseId ?? undefined`.

### Тесты и документация

- Интеграционный тест: сводка с `warehouseId` возвращает остаток/наличие по этому складу
  (в [`dashboard.test.ts`](../backend/test/dashboard.test.ts:42) — кейс с двумя складами).
- Обновить [`specs/v2/02-api.md`](../specs/v2/02-api.md:358) (параметр `warehouseId`, семантика)
  и [`README.md`](../README.md:36) (сводка с разрезом по складу).
- Запись в [`WORKLOG.md`](../WORKLOG.md:1).

## Затрагиваемые файлы

- `backend/src/dashboard/dashboard.service.ts`, `dashboard.controller.ts`,
  `backend/src/dashboard/dto/summary-query.dto.ts` (новый).
- `backend/test/dashboard.test.ts`.
- `frontend/src/hooks/use-dashboard.ts`, `frontend/src/hooks/query-keys.ts`,
  `frontend/src/api/endpoints.ts`, `frontend/src/pages/dashboard-page.tsx`.
- `specs/v2/02-api.md`, `README.md`, `WORKLOG.md`, `PROMPTS.md`.

## Definition of Done

- `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test` — зелёные
  (интеграционные тесты требуют PostgreSQL).
- Поведение: без выбора склада — как раньше (глобально); с выбранным складом —
  «Сумма остатков» и «Нет в наличии» соответствуют этому складу.

## Открытые вопросы (нужно подтверждение)

1. **Ожидаемое поведение сводки.** Делать карточки «Сумма остатков»/«Нет в наличии»
   зависимыми от выбранного склада (как «Топ выдачи»/«Лента активности»)? Или сводка
   должна оставаться глобальной по всем складам (как сейчас и как буквально написано
   в [`specs/v2/02-api.md`](../specs/v2/02-api.md:374))? Текущая спецификация и README
   противоречат друг другу.
2. **`outOfStock` и `isActive`.** Оставить фильтр «только активные товары» (как в v1)
   или считать все товары с нулевым остатком (буквально по спецификации)? Отмечено
   в ревью [`review-TASK6-backend-v2.md`](../results/review-TASK6-backend-v2.md:46).
3. **Сценарий воспроизведения.** Подтверждается ли, что расхождение наблюдается при
   **нескольких складах** (свежие демо-данные v2 / созданные склады), а не при обновлении
   с сохранением данных (там цифры совпадают)?
