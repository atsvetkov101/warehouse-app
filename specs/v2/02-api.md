# 02. Контракты API — v2

> **Версия спецификации: v2** · Статус: ✅ релиз v2 · Предшественник: [v1](../02-api.md)
> Реестр версий: [`docs/versions.md`](../../docs/versions.md)

REST API, базовый путь `/api`. JSON, UTF-8. Документация — Swagger/OpenAPI на `/api/docs`.

Изменения относительно v1: добавлен раздел **Warehouses**; остатки вынесены по складам;
операции принимают `warehouseId`; добавлен `POST /operations/transfer`.

## Общие соглашения

### Формат ошибок

Единый формат тела ошибки (все 4xx/5xx) — без изменений относительно v1:

```json
{
  "error": "insufficient_stock",
  "message": "Недостаточно товара на складе: доступно 0, запрошено 1",
  "details": { "available": 0, "requested": 1, "warehouseId": "…" },
  "idempotencyKey": "…",
  "timestamp": "2026-12-16T10:00:00Z"
}
```

### Коды ошибок (machine codes)

Коды v1 сохраняются; добавлены коды v2:

| Код                   | HTTP | Когда                                                       |
| --------------------- | ---- | ----------------------------------------------------------- |
| `unauthorized`        | 401  | Нет токена / токен невалиден / истёк                        |
| `forbidden`           | 403  | Нет прав роли / подмена userId (C10, C11)                   |
| `user_inactive`       | 403  | `user.isActive = false` (C12)                               |
| `not_found`           | 404  | Сущность не найдена (C13)                                   |
| `insufficient_stock`  | 409  | `issue`/`transfer`: остаток источника меньше запроса (C8)   |
| `product_inactive`    | 409  | Операция по неактивному товару (C6)                         |
| **`warehouse_inactive`** | 409 | Операция по неактивному складу (C7)                        |
| **`warehouse_taken`** | 409  | `warehouse.name`/`warehouse.code` уже занят (C17)           |
| **`warehouse_not_empty`** | 409 | Деактивация склада с ненулевым остатком (C18)            |
| `sku_taken`           | 409  | `sku` уже занят (C14)                                       |
| `category_taken`      | 409  | `category.name` уже занят (C15)                             |
| `category_in_use`     | 409  | Удаление категории с товарами (C16)                         |
| `username_taken`      | 409  | `username` уже занят (C19)                                  |
| `validation_failed`   | 422  | Ошибка DTO-валидации (C1–C5, C19)                           |
| `internal_error`      | 500  | Необработанное исключение, нарушение invariant на уровне БД |

### Аутентификация, пагинация, идемпотентность

- Аутентификация — как в v1 (JWT access 15 мин / refresh 7 дней, Bearer).
- Пагинация/сортировка — как в v1 (`page`, `pageSize`, `sortBy`, `sortDir`; ответ
  `{ items, meta }`).
- Идемпотентность — как в v1: `Idempotency-Key: <uuid>` обязателен для всех
  `POST /operations/*` (включая `transfer`); повтор → `200` с уже созданной операцией.

---

## Warehouses (склады) — **новый раздел**

Чтение — все роли. Запись — только `admin`.

### GET /warehouses

Список складов (пагинация).

**Query:** `page`, `pageSize`, `sortBy`, `sortDir`, `name` (поиск), `isActive` (`true`/`false`, default `true`).

**200:**

```json
{
  "items": [
    {
      "id": "…",
      "name": "Основной",
      "code": "MAIN",
      "address": "Москва, ул. Складская, 1",
      "isActive": true,
      "totalStockUnits": 1240,
      "productCount": 48,
      "createdAt": "…",
      "updatedAt": "…"
    }
  ],
  "meta": { "page": 1, "pageSize": 20, "total": 3, "totalPages": 1 }
}
```

`totalStockUnits` — сумма `stocks.quantity` по складу; `productCount` — число товаров с
ненулевым остатком на складе (вычисляемые агрегаты).

### POST /warehouses (admin)

**Request:** `{ "name": "Резервный", "code": "RES", "address": "…" }`
**201:** созданный склад.
**409** `warehouse_taken` — занят `name` или `code` (C17).
**422** `validation_failed`.

### PUT /warehouses/:id (admin)

**Request:** `{ "name": "…", "code": "…", "address": "…" }`
**200:** обновлённый склад.
**404** `not_found`. **409** `warehouse_taken`.

### DELETE /warehouses/:id (admin)

Мягкое удаление: `isActive = false` (BR-8).

**200:** `{ "id": "…", "isActive": false }`
**409** `warehouse_not_empty` — на складе есть ненулевой остаток (C18).
**404** `not_found`.

---

## Categories (категории)

Без изменений относительно v1 (CRUD, `productCount`, `409 category_taken` / `category_in_use`).
См. [`v1/02-api.md`](../02-api.md).

---

## Products (товары)

Чтение — все роли. Запись — только `admin`.

### GET /products

Список товаров с поиском и фильтрами. Остаток можно смотреть в разрезе склада.

**Query:**

- `page`, `pageSize`, `sortBy`, `sortDir`
- `name` — поиск по названию (case-insensitive)
- `sku` — точное совпадение артикула
- `categoryId` — фильтр по категории
- **`warehouseId`** — если задан: `stockCount` и фильтр `inStock` считаются по этому складу;
  если не задан: `stockCount` — суммарный остаток по всем складам
- `inStock` — `true` (остаток > 0) / `false` (остаток = 0) / опущено
- `isActive` — `true`/`false`, default `true`

**200:**

```json
{
  "items": [
    {
      "id": "…",
      "name": "Винт М6",
      "sku": "VT-M6",
      "unit": "шт",
      "category": { "id": "…", "name": "Крепёж" },
      "stockCount": 42,
      "isActive": true,
      "createdAt": "…",
      "updatedAt": "…"
    }
  ],
  "meta": { "page": 1, "pageSize": 20, "total": 53, "totalPages": 3 }
}
```

> `initialQuantity` и разбивка по складам в списке не возвращаются — доступны в карточке.

### GET /products/:id

Карточка товара: остатки **по каждому складу** и сводка по операциям.

**200:**

```json
{
  "id": "…",
  "name": "Винт М6",
  "sku": "VT-M6",
  "unit": "шт",
  "category": { "id": "…", "name": "Крепёж" },
  "isActive": true,
  "totalStock": 90,
  "stocks": [
    { "warehouse": { "id": "…", "name": "Основной", "code": "MAIN" }, "quantity": 50, "initialQuantity": 100 },
    { "warehouse": { "id": "…", "name": "Резервный", "code": "RES" }, "quantity": 40, "initialQuantity": 0 }
  ],
  "totals": { "issued": 58, "returned": 10, "restocked": 70, "transferredOut": 40, "transferredIn": 40 },
  "createdAt": "…",
  "updatedAt": "…"
}
```

`totalStock` и `totals` вычисляются агрегатом (представление, не инвариант).
**404** `not_found`.

### POST /products (admin)

Создание товара с начальным остатком на выбранном складе (BR-9).

**Request:**

```json
{
  "name": "Винт М6",
  "sku": "VT-M6",
  "categoryId": "…",
  "unit": "шт",
  "warehouseId": "…",
  "initialStock": 100
}
```

**201:** созданный товар (карточка, `stocks` содержит одну строку для `warehouseId` с
`initialQuantity = quantity = initialStock`).
**404** `not_found` — нет категории/склада.
**409** `sku_taken` (C14).
**422** `validation_failed`.

### PUT /products/:id (admin)

Редактирование атрибутов (name, sku, categoryId, unit, isActive). **Не меняет** остатки —
остаток меняется только операциями (BR-2).

**200:** обновлённый. **404** `not_found`. **409** `sku_taken`.

### DELETE /products/:id (admin)

Мягкое удаление: `isActive = false` (BR-8). **200:** `{ "id": "…", "isActive": false }`.

---

## Stocks (остатки по складам) — **новый раздел**

Чтение — все роли.

### GET /warehouses/:warehouseId/stocks

Остатки товаров на складе (пагинация). Удобно для «складской» страницы.

**Query:** `page`, `pageSize`, `sortBy`, `sortDir`, `name` (поиск по товару), `categoryId`, `inStock`.

**200:**

```json
{
  "items": [
    {
      "productId": "…",
      "name": "Винт М6",
      "sku": "VT-M6",
      "unit": "шт",
      "category": { "id": "…", "name": "Крепёж" },
      "quantity": 50,
      "isActive": true
    }
  ],
  "meta": { "…": "…" }
}
```

**404** `not_found` — нет склада.

---

## Operations (выдача / возврат / дозагрузка / перемещение)

Все endpoint принимают `Idempotency-Key` (обязателен). Общий shape тела:

```json
{
  "productId": "…",
  "warehouseId": "…",
  "quantity": 5,
  "recipientName": "Иванов И.И.",
  "comment": "…"
}
```

- `warehouseId` — **обязателен** для всех типов; для `transfer` — склад-источник.
- `recipientName` — обязателен для `issue`, опционален иначе (C4).
- `userId` **не передаётся в body** — берётся из токена (C10).

Общий shape ответа операции (201):

```json
{
  "id": "…",
  "idempotencyKey": "…",
  "type": "issue",
  "productId": "…",
  "product": { "id": "…", "name": "Винт М6" },
  "userId": "…",
  "user": { "id": "…", "displayName": "…" },
  "warehouse": { "id": "…", "name": "Основной", "code": "MAIN" },
  "targetWarehouse": null,
  "recipientName": "Иванов И.И.",
  "quantity": 5,
  "comment": "…",
  "createdAt": "…"
}
```

### POST /operations/issue (employee, admin)

Выдача товара со склада (уменьшает остаток склада).
**201.** **409** `insufficient_stock` (`details: { available, requested, warehouseId }`).
**409** `product_inactive` / `warehouse_inactive`. **404** `not_found`. **422** `validation_failed`.

### POST /operations/return (employee, admin)

Возврат на склад (увеличивает остаток склада). Ограничения по остатку нет.

### POST /operations/restock (admin only)

Дозагрузка/поступление на склад (увеличивает остаток). Только `admin` (C11).

### POST /operations/transfer (employee, admin) — **новый**

Перемещение товара между складами (BR-4). Уменьшает остаток склада-источника и увеличивает
остаток склада-получателя, сохраняя общее количество.

**Request:**

```json
{
  "productId": "…",
  "warehouseId": "…",
  "targetWarehouseId": "…",
  "quantity": 5,
  "comment": "…"
}
```

**201:** операция с `warehouse` (источник) и `targetWarehouse` (получатель).
**409** `insufficient_stock` — нехватка на складе-источнике (C8).
**409** `product_inactive` / `warehouse_inactive` (C6, C7).
**404** `not_found` — нет товара/склада.
**422** `validation_failed` — `targetWarehouseId` не задан или равен источнику (C5).

---

## Журналы операций

### GET /products/:productId/operations

Журнал по товару. **Query:** `page`, `pageSize`, `type`, **`warehouseId`** (опционально).
Элемент журнала включает `warehouse` и `targetWarehouse`. **404** `not_found`.

### GET /operations

Глобальный журнал. **Query:** `page`, `pageSize`, `type`, `productId`, `userId`,
**`warehouseId`**, `from`, `to`. Для `transfer` доступен фильтр по складу-источнику
(`warehouseId`) и получателю (дополнительно `targetWarehouseId`).

---

## Dashboard (статистика)

Чтение — все роли. Агрегаты вычисляются по запросу.

### GET /dashboard/summary

**Query:** `warehouseId` (опционально) — разрез сводки по складу.

**200:**

```json
{
  "totalProducts": 53,
  "activeProducts": 50,
  "totalWarehouses": 3,
  "totalStockUnits": 3720,
  "outOfStock": 3,
  "operationsByType": { "issue": 120, "return": 15, "restock": 8, "transfer": 12 },
  "lastUpdatedAt": "…"
}
```

`totalStockUnits` — сумма остатков; `outOfStock` — активные товары с нулевым остатком.
При заданном `warehouseId` обе величины считаются по этому складу (остаток на складе и
отсутствие положительного остатка на складе); без него — суммарно по всем складам.
`totalProducts`/`activeProducts`/`totalWarehouses`/`operationsByType` — глобальные.

### GET /dashboard/top-issued

Топ товаров по сумме выдачи за период. **Query:** `period` (`24h` | `7d` | `30d` | `all`,
default `7d`), `limit` (default 10, max 50), **`warehouseId`** (опционально).

### GET /dashboard/activity

Операции за период. **Query:** `period`, `limit`, **`warehouseId`** (опционально).

---

## Матрица ролей

| Endpoint                                  | admin | employee |
| ----------------------------------------- | ----- | -------- |
| POST /auth/login, /auth/refresh, GET /auth/me | ✓ | ✓        |
| GET /warehouses                           | ✓     | ✓        |
| POST/PUT/DELETE /warehouses…              | ✓     | ✗ (403)  |
| GET /warehouses/:id/stocks                | ✓     | ✓        |
| GET /categories                           | ✓     | ✓        |
| POST/PUT/DELETE /categories…              | ✓     | ✗ (403)  |
| GET /products, GET /products/:id          | ✓     | ✓        |
| POST/PUT/DELETE /products…                | ✓     | ✗ (403)  |
| POST /operations/issue                    | ✓     | ✓        |
| POST /operations/return                   | ✓     | ✓        |
| POST /operations/restock                  | ✓     | ✗ (403)  |
| POST /operations/transfer                 | ✓     | ✓        |
| GET /products/:id/operations, GET /operations | ✓ | ✓        |
| GET /dashboard/*                          | ✓     | ✓        |
