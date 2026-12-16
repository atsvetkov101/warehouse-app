# 02. Контракты API

> **Версия спецификации: v1** · Статус: ✅ релиз v1 · Преемник: [v2](./v2/README.md)
> Реестр версий: [`docs/versions.md`](../docs/versions.md)

REST API, базовый путь `/api`. JSON, UTF-8. Документация — Swagger/OpenAPI на `/api/docs`.

## Общие соглашения

### Формат ошибок

Единый формат тела ошибки (все 4xx/5xx):

```json
{
  "error": "insufficient_stock",
  "message": "Недостаточно товара: доступно 0, запрошено 1",
  "details": { "available": 0, "requested": 1 },
  "idempotencyKey": "…",
  "timestamp": "2026-12-12T10:00:00Z"
}
```

- `error` — машинный код (snake_case), стабильный для клиентов.
- `message` — человекочитаемое, на русском.
- `details` — опциональный объект с доп. полями.
- `idempotencyKey` — возвращается в 200-ответе идемпотентного повторения, чтобы клиент мог сопоставить.

### Коды ошибок (machine codes)

| Код                  | HTTP | Когда                                                       |
| -------------------- | ---- | ----------------------------------------------------------- |
| `unauthorized`       | 401  | Нет токена / токен невалиден / истёк                        |
| `forbidden`          | 403  | Нет прав роли (C8) / подмена userId (C7)                    |
| `user_inactive`      | 403  | `user.isActive = false` (C9)                                |
| `not_found`          | 404  | Сущность не найдена (C15)                                   |
| `insufficient_stock` | 409  | `issue`: `stockCount < quantity` (C1, C3)                   |
| `product_inactive`   | 409  | Операция по неактивному товару (C6)                         |
| `sku_taken`          | 409  | `sku` уже занят (C12)                                       |
| `category_taken`     | 409  | `category.name` уже занят (C13)                             |
| `category_in_use`    | 409  | Удаление категории с товарами (C16)                         |
| `username_taken`     | 409  | `username` уже занят (C14)                                  |
| `validation_failed`  | 422  | Ошибка DTO-валидации (C2, C4, C10, C11, C14)                |
| `internal_error`     | 500  | Необработанное исключение, нарушение invariant на уровне БД |

### Аутентификация

- `Authorization: Bearer <accessToken>` — на всех endpoints, кроме `POST /auth/login` и `POST /auth/refresh`.
- `accessToken` — JWT, TTL 15 минут, payload: `{ sub: userId, role: roleName, iat, exp }`.
- `refreshToken` — JWT, TTL 7 дней, передаётся в body `POST /auth/refresh` (не в cookie, чтобы API оставался stateless и легко тестировался).
- Логин по `username` + `password` (bcrypt-хеш в БД).

### Pagination и ordering

- Списки (`GET /products`, `GET /operations`, `GET /categories`) поддерживают:
  - `page` (1-based, default 1), `pageSize` (default 20, max 100)
  - `sortBy` (default `createdAt`), `sortDir` (`asc` | `desc`, default `desc`)
- Ответ обёрнут: `{ items: [...], meta: { page, pageSize, total, totalPages } }`.

### Идемпотентность

- `POST /operations/issue`, `POST /operations/return`, `POST /operations/restock` принимают
  заголовок **`Idempotency-Key: <uuid>`** (обязательный).
- При повторении с тем же ключом сервер возвращает **200** и уже созданную операцию
  (поле `idempotencyKey` в ответе совпадает с заголовком). Не создаёт дубль (BR-4, C5, T4).
- Ключ живёт в БД (UNIQUE), не вычищается.

---

## Auth

### POST /auth/login

Вход по паролю. Выдаёт access + refresh токены.

**Request:**

```json
{ "username": "admin", "password": "admin123" }
```

**200:**

```json
{
  "accessToken": "…",
  "refreshToken": "…",
  "user": { "id": "…", "username": "admin", "displayName": "Админ", "role": "admin" }
}
```

**401** `unauthorized` — неверный логин/пароль.
**403** `user_inactive` — пользователь деактивирован.

### POST /auth/refresh

Обновление access-токена по refresh-токену.

**Request:** `{ "refreshToken": "…" }`

**200:** `{ "accessToken": "…", "refreshToken": "…" }` (оба новых, старый refresh инвалидируется).

**401** `unauthorized` — refresh невалиден/истёк.

### GET /auth/me

Текущий пользователь по access-токену.

**200:**

```json
{ "id": "…", "username": "…", "displayName": "…", "role": "admin", "isActive": true }
```

---

## Categories (категории)

Чтение — все роли. Запись — только `admin`.

### GET /categories

Список категорий (пагинация).

**Query:** `page`, `pageSize`, `sortBy`, `sortDir`, `name` (поиск по названию, опционально).

**200:** `{ items: [ { "id", "name", "description", "productCount" } ], meta: { … } }`

### POST /categories (admin)

**Request:** `{ "name": "Крепёж", "description": "…" }`
**201:** созданная категория.
**409** `category_taken` — name занят (C13).
**422** `validation_failed`.

### PUT /categories/:id (admin)

**Request:** `{ "name": "…", "description": "…" }`
**200:** обновлённая.
**404** `not_found`. **409** `category_taken`.

### DELETE /categories/:id (admin)

**204** — удалено.
**409** `category_in_use` — есть товары (C16).
**404** `not_found`.

---

## Products (товары)

Чтение — все роли. Запись — только `admin`.

### GET /products

Список товаров с поиском и фильтрами (ключевая страница каталога).

**Query:**

- `page`, `pageSize`, `sortBy`, `sortDir`
- `name` — поиск по названию (case-insensitive, `LIKE %…%`)
- `sku` — точное совпадение артикула
- `categoryId` — фильтр по категории
- `inStock` — `true` (остаток > 0) / `false` (остаток = 0) / опущено (все)
- `isActive` — `true`/`false`, default `true` (неактивные скрыты)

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

`initialStock` **не** возвращается в списках (внутреннее поле для сверки); доступно в карточке.

### GET /products/:id

Карточка товара — включает `initialStock` и сводку по операциям.

**200:**

```json
{
  "id": "…",
  "name": "Винт М6",
  "sku": "VT-M6",
  "unit": "шт",
  "category": { "id": "…", "name": "Крепёж" },
  "stockCount": 42,
  "initialStock": 100,
  "isActive": true,
  "totals": { "issued": 58, "returned": 10, "restocked": 50 },
  "createdAt": "…",
  "updatedAt": "…"
}
```

`totals` вычисляются агрегатом по `operations` (представление, не инвариант — см. 01-domain «Что вычисляется по БД»).

**404** `not_found`.

### POST /products (admin)

Создание товара с начальным остатком.

**Request:**

```json
{
  "name": "Винт М6",
  "sku": "VT-M6",
  "categoryId": "…",
  "unit": "шт",
  "initialStock": 100
}
```

**201:** созданный товар (`stockCount` и `initialStock` равны `initialStock`).
**404** `not_found` — нет категории.
**409** `sku_taken` (C12).
**422** `validation_failed`.

### PUT /products/:id (admin)

Редактирование атрибутов (name, sku, categoryId, unit, isActive). **Не меняет** `stockCount`
и `initialStock` — остаток меняется только операциями (BR-2, T2).

**Request:** `{ "name": "…", "sku": "…", "categoryId": "…", "unit": "…", "isActive": true }`
**200:** обновлённый.
**404** `not_found`. **409** `sku_taken`.

### DELETE /products/:id (admin)

Мягкое удаление: `isActive = false` (BR-7). Жёсткого удаления нет.

**200:** `{ "id": "…", "isActive": false }`
**404** `not_found`.

---

## Operations (выдача / возврат / дозагрузка)

Все три endpoint принимают `Idempotency-Key` заголовок (обязателен).

Общий shape тела (различается `type` и обязательностью `recipientName`):

```json
{
  "productId": "…",
  "quantity": 5,
  "recipientName": "Иванов И.И.",
  "comment": "…"
}
```

- `recipientName` — обязателен для `issue`, опционален для `return`/`restock` (C11).
- `userId` **не передаётся в body** — берётся из токена (C7).

### POST /operations/issue (employee, admin)

Выдача товара (уменьшает остаток).

**201:**

```json
{
  "id": "…",
  "idempotencyKey": "…",
  "type": "issue",
  "productId": "…",
  "product": { "id": "…", "name": "Винт М6" },
  "userId": "…",
  "user": { "id": "…", "displayName": "…" },
  "recipientName": "Иванов И.И.",
  "quantity": 5,
  "comment": "…",
  "createdAt": "…"
}
```

**200** — идемпотентное повторение (тот же `idempotencyKey`), возвращает уже созданную.
**401** `unauthorized`. **404** `not_found` (товар).
**409** `insufficient_stock` (C1/C3) — `details: { available, requested }`.
**409** `product_inactive` (C6).
**422** `validation_failed` (C2, C4, C10, C11).

### POST /operations/return (employee, admin)

Возврат товара (увеличивает остаток). Ограничения по остатку нет.

Коды как у `issue`, за исключением `insufficient_stock` (не применим).

### POST /operations/restock (admin only)

Дозагрузка / поступление (увеличивает остаток). Только `admin` (C8).

Коды как у `return` + **403** `forbidden` для `employee`.

### GET /products/:productId/operations

Журнал операций по товару (пагинация, по умолчанию новые сверху).

**Query:** `page`, `pageSize`, `type` (`issue`|`return`|`restock`, опционально).

**200:**

```json
{
  "items": [
    {
      "id": "…",
      "type": "issue",
      "quantity": 5,
      "user": { "id": "…", "displayName": "Сотрудник 1" },
      "recipientName": "Иванов И.И.",
      "comment": "…",
      "createdAt": "…"
    }
  ],
  "meta": { "…": "…" }
}
```

**404** `not_found` — нет товара.

### GET /operations

Глобальный журнал всех операций (для дашборда/аудита).

**Query:** `page`, `pageSize`, `type`, `productId`, `userId`, `from`, `to` (timestamptz).

**200:** `{ items: [ …операция… ], meta: { … } }`

---

## Dashboard (статистика)

Чтение — все роли. Агрегаты вычисляются по запросу (представление).

### GET /dashboard/summary

Сводка.

**200:**

```json
{
  "totalProducts": 53,
  "activeProducts": 50,
  "totalStockUnits": 1240,
  "outOfStock": 3,
  "operationsByType": { "issue": 120, "return": 15, "restock": 8 },
  "lastUpdatedAt": "…"
}
```

### GET /dashboard/top-issued

Топ товаров по сумме выдачи за период.

**Query:** `period` (`24h` | `7d` | `30d` | `all`, default `7d`), `limit` (default 10, max 50).

**200:**

```json
{
  "items": [{ "productId": "…", "name": "Винт М6", "issuedTotal": 320, "returnTotal": 10 }]
}
```

### GET /dashboard/activity

Операции за период (лента активности).

**Query:** `period` (как выше), `limit` (default 20).

**200:** `{ "items": [ …операция… ] }`

---

## Матрица ролей

| Endpoint                         | admin | employee |
| -------------------------------- | ----- | -------- |
| POST /auth/login                 | ✓     | ✓        |
| POST /auth/refresh               | ✓     | ✓        |
| GET /auth/me                     | ✓     | ✓        |
| GET /categories                  | ✓     | ✓        |
| POST/PUT/DELETE /categories…     | ✓     | ✗ (403)  |
| GET /products, GET /products/:id | ✓     | ✓        |
| POST/PUT/DELETE /products…       | ✓     | ✗ (403)  |
| POST /operations/issue           | ✓     | ✓        |
| POST /operations/return          | ✓     | ✓        |
| POST /operations/restock         | ✓     | ✗ (403)  |
| GET /products/:id/operations     | ✓     | ✓        |
| GET /operations                  | ✓     | ✓        |
| GET /dashboard/*                 | ✓     | ✓        |
