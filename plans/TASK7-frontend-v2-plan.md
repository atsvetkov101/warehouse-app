# План: TASK7 — Фронтенд v2 (несколько складов)

> **Версия: неверсионируемый** · Тип: план работ.
> Задача: [`tasks/TASK7-frontend-v2.md`](../tasks/TASK7-frontend-v2.md)
> Спецификация: [`specs/v2/03-frontend.md`](../specs/v2/03-frontend.md)

## Цель

Реализовать на фронтенде экраны для работы с **несколькими складами** согласно
`specs/v2/03-frontend.md`: глобальный выбор склада, остатки по складам, форма перемещения,
страница складов (admin), обновлённые каталог/карточка/журнал/дашборд.

## Входные данные

- [`tasks/TASK7-frontend-v2.md`](../tasks/TASK7-frontend-v2.md) — постановка.
- [`specs/v2/03-frontend.md`](../specs/v2/03-frontend.md) — страницы, UX, тесты.
- [`specs/v2/02-api.md`](../specs/v2/02-api.md) — контракты warehouses/stocks/operations/dashboard.
- Реализованный бэкенд v2 (`backend/src/**`) — фактические shape ответов.

## Ключевые решения

1. **Типы и схемы** зеркалят бэкенд v2: `Warehouse`, `WarehouseStockItem`, `ProductStock`,
   `OperationType.transfer`; карточка товара получает `totalStock` + `stocks[]` + расширенный
   `totals`; `Operation` — `warehouseId`/`warehouse`/`targetWarehouseId`/`targetWarehouse`.
2. **Активный склад** — Zustand-стор `stores/warehouse-store.ts` (persist в localStorage,
   `warehouseId: string | null`, `null` = «Все склады»). Влияет на каталог, карточку,
   журналы, дашборд.
3. **`WarehouseSelect`** — переиспользуемый controlled-компонент (fetch активных складов,
   опция «Все склады», исключение склада-источника для получателя); в формах подключается
   через RHF `Controller`.
4. **Форма операции** расширена режимом `transfer`: селектор источника (по умолчанию —
   активный склад), селектор получателя (исключая источник), кнопка недоступна без получателя.
   Идемпотентность v1 сохранена: ключ на открытие формы, не сбрасывается при 409,
   защита от двойного клика (disabled + спиннер), показ `details.available/requested`.
5. **Страница складов** (admin): список с `totalStockUnits`/`productCount`, CRUD через модалки,
   предупреждение `warehouse_not_empty`.
6. **Обработка ошибок** дополнена кодами `warehouse_inactive`, `warehouse_not_empty`,
   `warehouse_taken`.

## Шаги

### 1. План и фиксация промта
- Создать `plans/TASK7-frontend-v2-plan.md` (этот файл).
- Зафиксировать промт в [`PROMPTS.md`](../PROMPTS.md) (сверху).

### 2. Типы и контракты
- `types/api.ts` — `Warehouse`, `WarehouseInput`, `WarehouseStockItem`, `ProductStock`,
  `OperationType.transfer`, `OperationInput.warehouseId`, `TransferInput`, `ProductCreateInput.warehouseId`,
  `ProductCard.totalStock/stocks`, `DashboardSummary.totalWarehouses`.
- `types/api.schemas.ts` — Zod-схемы складов/остатков, расширение `operationTypeSchema`,
  `productCardSchema`, `operationSchema`, `dashboardSummarySchema`.
- `api/endpoints.ts` — `warehousesApi` (+ stocks), `operationsApi.transfer`,
  `warehouseId` в параметрах products/operations/dashboard; создание/обновление товара — карточка.

### 3. Хуки и состояние
- `hooks/query-keys.ts` — ключи складов/остатков склада; ключи дашборда с `warehouseId`.
- `stores/warehouse-store.ts` — активный склад.
- `hooks/use-warehouses.ts` — список/остатки/CRUD складов.
- `hooks/use-products.ts`, `hooks/use-operations.ts` (+`useTransfer`), `hooks/use-dashboard.ts` —
  параметр склада и инвалидация складов/остатков.

### 4. Компоненты и формы
- `features/warehouse-select.tsx`, `features/warehouse-form.tsx`.
- `features/operation-form.tsx` — селектор склада + режим `transfer`.
- `features/product-form.tsx` — `warehouseId` + `initialStock` (только создание).
- `components/layout.tsx` — пункт «Склады» (admin) и глобальный селектор склада.
- `components/badge.tsx` + `styles.css` — вариант `transfer`.

### 5. Страницы и роутинг
- `pages/warehouses-page.tsx` (admin) + маршрут `/warehouses`.
- `pages/catalog-page.tsx` — фильтр по активному складу.
- `pages/product-detail-page.tsx` — остатки по складам, суммарный остаток, «Переместить», журнал со складами.
- `pages/operations-page.tsx` — колонки склада/получателя, фильтр по активному складу.
- `pages/dashboard-page.tsx` — карточки складов/`transfer`, фильтр по складу.

### 6. Тесты
- Обновить `operation-form.spec.tsx` и `product-detail-page.spec.tsx` под v2.
- Новые: форма перемещения (получатель ≠ источник, кнопка без получателя недоступна),
  `warehouse-store` (смена склада меняет фильтр каталога).

### 7. Проверка и документация
- `pnpm build` / `lint` / `typecheck` / `test` (frontend) — зелёные.
- Обновить `README.md` (публичное поведение v2) и `WORKLOG.md`.

## Критерии готовности (DoD)

- Все страницы реализованы согласно `specs/v2/03-frontend.md`.
- Все команды `package.json` (build / start / dev / test / lint / typecheck) проходят.
- «Сложное место» UX (идемпотентность, двойной клик, `insufficient_stock`) сохранено и покрыто тестами.
- `PROMPTS.md` и `WORKLOG.md` обновлены.
