# 01. Доменные сущности и правила — v2

> **Версия спецификации: v2** · Статус: 🚧 в разработке · Предшественник: [v1](../01-domain.md)
> Реестр версий: [`docs/versions.md`](../../docs/versions.md)

Изменение относительно v1: добавляется сущность **Warehouse** (склад), остаток выносится
в отдельную сущность **Stock** (остаток товара на складе), появляется тип операции
**`transfer`** (перемещение между складами). Каталог (категории, товары) и роли не меняются.

## Сущности

### Role (Роль)

Без изменений относительно v1 ([`v1/01-domain.md`](../01-domain.md)).

| Поле          | Тип            | Ограничения      |
| ------------- | -------------- | ---------------- |
| `id`          | UUID           | PK, generated    |
| `name`        | string         | unique, не пусто |
| `description` | string \| null | —                |

Роли: `admin`, `employee`. Матрица прав расширена (см. BR-7).

### User (Пользователь)

Без изменений относительно v1.

| Поле           | Тип         | Ограничения                             |
| -------------- | ----------- | --------------------------------------- |
| `id`           | UUID        | PK, generated                           |
| `username`     | string      | unique, 3–32 символа                    |
| `passwordHash` | string      | bcrypt hash, не сериализуется в API     |
| `displayName`  | string      | не пусто                                |
| `roleId`       | UUID        | FK → Role.id, не null                   |
| `isActive`     | boolean     | default `true`; `false` — вход запрещён |
| `createdAt`    | timestamptz | —                                       |
| `updatedAt`    | timestamptz | —                                       |

### Category (Категория)

Без изменений относительно v1. Удаление запрещено, если на неё ссылаются товары.

| Поле          | Тип            | Ограничения          |
| ------------- | -------------- | -------------------- |
| `id`          | UUID           | PK, generated        |
| `name`        | string         | unique, 1–64 символа |
| `description` | string \| null | —                    |
| `createdAt`   | timestamptz    | —                    |

### Product (Товар)

**Изменение v2:** поля `stockCount` и `initialStock` **удалены** — остаток теперь живёт
в `Stock` (по складам). Товар — глобальная сущность, не привязана к складу.

| Поле         | Тип            | Ограничения                                                               |
| ------------ | -------------- | ------------------------------------------------------------------------- |
| `id`         | UUID           | PK, generated                                                             |
| `name`       | string         | 1–128, не обязательно unique                                              |
| `sku`        | string \| null | unique when not null — артикул                                            |
| `categoryId` | UUID           | FK → Category.id, не null, `ON DELETE RESTRICT`                           |
| `unit`       | string         | единица измерения: «шт», «м», «кг» и т.п., 1–16                           |
| `isActive`   | boolean        | default `true`; `false` — товар скрыт из выдачи, операции запрещены       |
| `createdAt`  | timestamptz    | —                                                                         |
| `updatedAt`  | timestamptz    | —                                                                         |

### Warehouse (Склад) — **новая сущность**

| Поле          | Тип            | Ограничения                                            |
| ------------- | -------------- | ------------------------------------------------------ |
| `id`          | UUID           | PK, generated                                          |
| `name`        | string         | unique, 1–64 символа                                   |
| `code`        | string         | unique, 1–16 символа — короткий код (например, `MAIN`) |
| `address`     | string \| null | —                                                      |
| `isActive`    | boolean        | default `true`; `false` — операции по складу запрещены |
| `createdAt`   | timestamptz    | —                                                      |
| `updatedAt`   | timestamptz    | —                                                      |

- Склад деактивируется (soft), жёсткое удаление недоступно — журнал операций сохраняет
  ссылку на склад (FK `ON DELETE RESTRICT`).
- Деактивация склада запрещена, если на нём есть ненулевой остаток любого товара
  (`409 warehouse_not_empty`, см. **C18**).

### Stock (Остаток товара на складе) — **новая сущность**

| Поле              | Тип         | Ограничения                                                       |
| ----------------- | ----------- | ----------------------------------------------------------------- |
| `id`              | UUID        | PK, generated                                                     |
| `productId`       | UUID        | FK → Product.id, не null, `ON DELETE RESTRICT`                    |
| `warehouseId`     | UUID        | FK → Warehouse.id, не null, `ON DELETE RESTRICT`                  |
| `quantity`        | integer     | **`CHECK (quantity >= 0)`**, default `0` — текущий остаток         |
| `initialQuantity` | integer     | начальное количество на момент создания пары (снэпшот для BR-2)   |
| `createdAt`       | timestamptz | —                                                                 |
| `updatedAt`       | timestamptz | —                                                                 |

- **`UNIQUE (product_id, warehouse_id)`** — не более одной строки остатка на пару
  «товар × склад».
- Строка остатка создаётся **лениво** при первой операции над парой:
  - при создании товара — для выбранного склада с `initialQuantity = quantity = initialStock`;
  - при первой операции над парой (restock/return/transfer-in) — с `initialQuantity = 0`,
    далее `quantity` набирается операциями.
- Отсутствие строки `Stock` трактуется как остаток `0` (нет остатка).

### Operation (Операция)

**Изменение v2:** добавлены поля `warehouseId` (склад операции) и `targetWarehouseId`
(склад-получатель для `transfer`); расширен список `type`.

| Поле                | Тип                                             | Ограничения                                                                                                                                     |
| ------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                | UUID                                            | PK, generated                                                                                                                                   |
| `idempotencyKey`    | UUID                                            | **UNIQUE**, генерируется клиентом при открытии формы                                                                                            |
| `type`              | `issue` \| `return` \| `restock` \| `transfer`  | `issue` — выдача (−), `return` — возврат (+), `restock` — дозагрузка (+) от админа, `transfer` — перемещение (− источник / + получатель)          |
| `productId`         | UUID                                            | FK → Product.id, не null                                                                                                                        |
| `userId`            | UUID                                            | FK → User.id, не null — кто выполнил операцию                                                                                                   |
| `warehouseId`       | UUID                                            | FK → Warehouse.id, не null — склад операции (для `transfer` — **склад-источник**)                                                                |
| `targetWarehouseId` | UUID \| null                                    | FK → Warehouse.id, `NULL` для issue/return/restock; **не null** для `transfer` — склад-получатель                                                |
| `recipientName`     | string \| null                                  | для `issue`: кому выдан; для `return` — кто вернул; для `restock` — поставщик; для `transfer` — основание/комментарий получателя (опционально)    |
| `quantity`          | integer                                         | `CHECK (quantity > 0)`, не null                                                                                                                 |
| `comment`           | string \| null                                  | —                                                                                                                                               |
| `createdAt`         | timestamptz                                     | —                                                                                                                                               |

- `CHECK`: `type = 'transfer'` ⟺ `target_warehouse_id IS NOT NULL` (см. 04-database).
- `CHECK`: `type = 'transfer'` → `warehouse_id <> target_warehouse_id`.

Индексы: `UNIQUE (idempotency_key)`; `(product_id, created_at DESC)` — журнал по товару;
`(warehouse_id, created_at DESC)` и `(target_warehouse_id, created_at DESC)` — журнал/дашборд
по складу.

## Связи

```
Role      1 ──── N  User
Category  1 ──── N  Product
Product   1 ──── N  Stock
Warehouse 1 ──── N  Stock
Product   1 ──── N  Operation
User      1 ──── N  Operation
Warehouse 1 ──── N  Operation            (склад операции / источник)
Warehouse 1 ──── N  Operation            (склад-получатель, только transfer)
```

## Бизнес-правила

### BR-1. Остаток на складе не отрицательный

`stocks.quantity >= 0` — гарантируется `CHECK`-constraint на уровне БД и проверкой
в транзакции перед `UPDATE` (см. **C8**).

### BR-2. Остаток на складе = initialQuantity + Σ(операций, влияющих на склад)

Для любой пары `(product, warehouse)` в любой момент:

```
quantity(product, warehouse) =
      initialQuantity(product, warehouse)
    − SUM(quantity WHERE type = 'issue'    AND product_id = p AND warehouse_id = w)
    + SUM(quantity WHERE type = 'return'   AND product_id = p AND warehouse_id = w)
    + SUM(quantity WHERE type = 'restock'  AND product_id = p AND warehouse_id = w)
    − SUM(quantity WHERE type = 'transfer' AND product_id = p AND warehouse_id = w)          -- исходящее
    + SUM(quantity WHERE type = 'transfer' AND product_id = p AND target_warehouse_id = w)   -- входящее
```

Гарантируется тем, что `stocks.quantity` обновляется **только** в той же транзакции,
что и `INSERT` в `operations`. Отдельного API для прямого изменения остатка нет.
Автотест (интеграционный) регулярно сверяет это равенство по всем парам.

### BR-3. Выдача / перемещение не могут превысить остаток склада

При `issue` и `transfer` (для склада-источника) в транзакции:
`SELECT quantity FROM stocks WHERE product_id = ? AND warehouse_id = ? FOR UPDATE` →
если строки нет или `quantity < quantity_запроса` → `409 CONFLICT` с телом
`{ error: 'insufficient_stock', available: N, requested: M }` (см. **C8**).

`return`, `restock` и входящая часть `transfer` (склад-получатель) ограничения по остатку
не имеют (увеличивают его).

### BR-4. Перемещение сохраняет общее количество

`transfer` в одной транзакции уменьшает `quantity` на складе-источнике и увеличивает на
складе-получателе на одно и то же `quantity`. Сумма остатков товара по всем складам
**не меняется**:

```
Σ_w quantity(product, w)   — инвариант (не зависит от transfer)
```

Склады-источник и получатель должны быть **различны** (иначе `422`, см. **C5**).
Проверяется тестом **T5**.

### BR-5. Идемпотентность

`idempotency_key` — UUID, генерируется фронтендом при открытии формы операции и
передаётся в каждый `POST /operations/...`. UNIQUE-индекс на `operations.idempotency_key`
гарантирует, что повторный запрос с тем же ключом **не создаёт** вторую запись.
Повтор возвращает **200** с уже созданной операцией (не 409) (см. **C9**; тест **T4**).

### BR-6. Операции только для активных товаров и складов

`POST /operations/...` возвращает `409` если `product.isActive = false`
(`product_inactive`) или `warehouse.isActive = false` / `targetWarehouse.isActive = false`
(`warehouse_inactive`) (см. **C6**, **C7**).

### BR-7. Ролевые ограничения

- **admin**: CRUD категорий, товаров и **складов**; все чтения; создание `restock`.
- **employee**: чтение каталога и складов, `issue`, `return`, **`transfer`**, чтение
  журнала и дашборда. Не может менять каталог/склады и создавать `restock` (403).
- `transfer` доступен **обеим ролям** (перемещение — складская операция; решение v2).
- **Неактивный пользователь** (`isActive = false`): вход запрещён, токены не выдаются.

### BR-8. Удаление (деактивация) сущностей

- Удаление товара — мягкое (`isActive = false`), журнал сохраняет ссылку (BR v1-7).
- Удаление склада — мягкое (`isActive = false`); запрещено при ненулевом остатке
  (`409 warehouse_not_empty`).
- Удаление категории, на которую ссылаются товары, запрещено (v1).

### BR-9. Создание товара задаёт начальный остаток на выбранном складе

При `POST /products` admin указывает `warehouseId` и `initialStock` — создаётся строка
`Stock` для пары `(product, warehouseId)` с `initialQuantity = quantity = initialStock`.
Остальные склады начинают с остатка `0`. Начальный остаток на нескольких складах сразу
задаётся последующими `restock`/`transfer`.

## Инварианты и механизмы их сохранения

Инварианты — утверждения о данных, истинные после любого коммита. Они **не вычисляются** —
они **сохраняются** механизмами и проверяются тестами/агрегатами.

### Инварианты, сохраняемые БД (PostgreSQL constraints)

| Инвариант                                                       | Механизм                                                        |
| -------------------------------------------------------------- | -------------------------------------------------------------- |
| `stocks.quantity >= 0`                                         | `CHECK (quantity >= 0)` на `stocks`                            |
| `stocks.initial_quantity >= 0`                                 | `CHECK (initial_quantity >= 0)` на `stocks`                    |
| Остаток уникален на пару `(product, warehouse)`                | `UNIQUE (product_id, warehouse_id)` на `stocks`                |
| `quantity > 0`                                                 | `CHECK (quantity > 0)` на `operations`                         |
| `idempotency_key` уникален                                     | `UNIQUE (idempotency_key)` на `operations`                     |
| `type` — из допустимого набора                                 | `CHECK (type IN ('issue','return','restock','transfer'))`      |
| `transfer` ⟺ `target_warehouse_id IS NOT NULL`                 | `CHECK` на `operations`                                        |
| `transfer` → источник ≠ получатель                             | `CHECK` на `operations`                                        |
| FK `product_id`, `warehouse_id`, `target_warehouse_id`, `user_id`, `role_id`, `category_id` | `FK … ON DELETE RESTRICT`                    |

### Инварианты, сохраняемые приложением (NestJS)

| Инвариант                                                                 | Механизм                                                                                     |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `quantity = initialQuantity ± Σ(операций)` по каждой паре (BR-2)          | Атомарная транзакция: `UPDATE stocks` и `INSERT operations` в одном `COMMIT`                  |
| `stocks.quantity` меняется только операциями                              | Нет API прямого изменения остатка; только сервис операций пишет                               |
| Выдача/перемещение не превышают остаток источника                         | `SELECT … FOR UPDATE` + проверка `quantity >= quantity_запроса` в транзакции                  |
| Перемещение сохраняет общее количество (BR-4)                             | Две записи `UPDATE stocks` (±qty) в одной транзакции с блокировкой двух строк                  |
| Операция только для активных товара и складов                             | Проверка `isActive` в транзакции перед `INSERT`                                              |
| `restock` создаёт только admin                                            | Проверка роли в сервисе операций                                                             |
| Неактивный пользователь не может работать                                | Проверка `isActive` при валидации токена                                                     |

### Проверки в коде (рантайм) — C-инварианты

Границы проверок те же, что в v1: DTO-валидация (422) → guard (401/403) → сервис до
транзакции (404/409) → внутри транзакции (409). БД-`CHECK`/`UNIQUE`/`FK` — последний барьер.

| #   | Инвариант                                                              | Где                                                         | Ошибка                    | Стена |
| --- | --------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------- | ----- |
| C1  | `quantity > 0`, целое                                                  | DTO-валидация `POST /operations/*`                          | 422                       | 1     |
| C2  | `type ∈ {issue, return, restock, transfer}`                           | DTO-валидация (`as const` объект)                           | 422                       | 1     |
| C3  | `idempotencyKey` — валидный UUID                                       | DTO-валидация                                               | 422                       | 1     |
| C4  | `recipientName` обязателен для `issue`, опционален иначе               | DTO-валидация с учётом `type`                               | 422                       | 1     |
| C5  | `transfer`: `targetWarehouseId` задан и ≠ `warehouseId`               | DTO-валидация                                               | 422                       | 1     |
| C6  | `product.isActive === true`                                           | Транзакция, после загрузки товара                           | 409 `product_inactive`    | 4     |
| C7  | `warehouse.isActive === true` (и получателя для transfer)             | Транзакция, после загрузки складов                          | 409 `warehouse_inactive`  | 4     |
| C8  | `available >= quantity` для `issue`/`transfer` (источник)             | Транзакция, после `FOR UPDATE` строки `stocks`              | 409 `insufficient_stock`  | 4     |
| C9  | `idempotencyKey` уникален → идемпотентный повтор                      | Сервис: `SELECT … WHERE idempotency_key = ?`; при 23505 — вернуть существующую | 200            | 3+4   |
| C10 | `userId` = текущий пользователь из токена (не из body)                | Сервис операций                                             | 403                       | 2     |
| C11 | `restock` только `admin`                                             | `RolesGuard` + сервис                                       | 403                       | 2     |
| C12 | `user.isActive === true`                                             | Guard валидации токена / login                              | 401/403                   | 2     |
| C13 | `product` / `category` / `warehouse` существуют по `id`              | Сервис: загрузка сущности                                   | 404 `not_found`           | 3     |
| C14 | `sku` unique when not null                                           | Сервис `POST/PUT /products`                                 | 409 `sku_taken`           | 3     |
| C15 | `category.name` unique                                               | Сервис категорий                                            | 409 `category_taken`      | 3     |
| C16 | Нельзя удалить категорию с товарами                                  | Сервис `DELETE /categories`                                 | 409 `category_in_use`     | 3     |
| C17 | `warehouse.name` / `warehouse.code` unique                           | Сервис складов                                             | 409 `warehouse_taken`     | 3     |
| C18 | Нельзя деактивировать склад с ненулевым остатком                     | Сервис `DELETE /warehouses/:id`: `SUM(quantity) > 0`         | 409 `warehouse_not_empty` | 3     |
| C19 | `username` unique, 3–32 символа                                      | DTO + сервис при создании пользователя                      | 409/422                   | 1+3   |

### Проверки тестами — T-инварианты

| #   | Инвариант                                                                 | Почему только тест                        | Как                                                    |
| --- | ------------------------------------------------------------------------- | ----------------------------------------- | ------------------------------------------------------ |
| T1  | Нет отрицательных остатков по всем `(product, warehouse)` (BR-1)          | Свойство всей истории                     | Интеграционный `stock-consistency`                     |
| T2  | `quantity = initialQuantity ± Σ(операций)` по паре (BR-2)                 | Свойство всей истории, не одного запроса  | Интеграционный `stock-consistency`                     |
| T3  | Конкурентная выдача последней единицы со склада → один 201, один 409      | Нужны два потока одновременно             | Интеграционный конкурентный тест                       |
| T4  | Идемпотентность: 2 запроса с одним key → 1 операция, оба 200              | Нужен повторный запрос                    | Интеграционный тест                                    |
| T5  | `transfer` сохраняет суммарное количество товара (BR-4)                   | Свойство пары складов                     | Интеграционный `transfer`-тест                         |
| T6  | `transfer` атомарен: при нехватке — 409 и **ни одна** строка не изменилась | Нужна проверка отката транзакции          | Интеграционный `transfer`-тест                         |
| T7  | Миграция `v1→v2` без потери данных                                        | Свойство процесса развёртывания           | Сценарий: `pg_dump` v1 + данные → v2 → сверка          |

### Что **вычисляется** по БД (не инварианты)

- **Интеграционный тест** `stock-consistency` — вычисляет ожидаемый `quantity` по формуле
  BR-2 из журнала и сравнивает с реальным (по всем парам).
- **Дашборд** — агрегаты (суммарные остатки, топ выдачи, активность) вычисляются по запросу.
- **Сверка миграции** (T7) — сравнение агрегатов до/после; это проверка, а не механизм.

## Сложное место — модель поведения

### Конкурентная выдача последней единицы со склада

Применимо к `issue` и к исходящей части `transfer`. Блокируется строка `stocks` пары
`(product, source warehouse)`.

```
Stock(product P, склад W1): quantity = 1

Поток A: BEGIN → SELECT quantity FROM stocks WHERE (P,W1) FOR UPDATE (1)
         → UPDATE stocks SET quantity = 0 WHERE (P,W1) → INSERT operation → COMMIT
Поток B: BEGIN → SELECT … FOR UPDATE (блокируется, ждёт A)
         → после COMMIT A видит quantity = 0 → 0 < 1 → ROLLBACK → 409 insufficient_stock
```

Один получает, второй — понятный отказ `insufficient_stock`.

### Атомарность перемещения (два склада)

`transfer` меняет **две** строки `stocks` в одной транзакции. Чтобы избежать дедлока при
встречных перемещениях (`W1→W2` и `W2→W1` одновременно), строки блокируются в
**детерминированном порядке** (например, по возрастанию `warehouse_id`).

```
transfer P: W1 → W2, qty = 5
BEGIN
  -- блокировка двух строк в детерминированном порядке (по warehouse_id)
  SELECT … FROM stocks WHERE (P, min(W1,W2)) FOR UPDATE
  SELECT … FROM stocks WHERE (P, max(W1,W2)) FOR UPDATE
  -- проверка остатка на источнике
  if quantity(P, W1) < 5 → ROLLBACK → 409 insufficient_stock   (T6)
  UPDATE stocks SET quantity = quantity - 5 WHERE (P, W1)      -- источник
  UPDATE stocks SET quantity = quantity + 5 WHERE (P, W2)      -- получатель (upsert)
  INSERT INTO operations (type='transfer', warehouse_id=W1, target_warehouse_id=W2, …)
COMMIT
```

Суммарное количество по товару сохраняется (BR-4, T5).

### Двойной клик

Как в v1: `idempotency_key` генерируется при **открытии формы**; повтор с тем же ключом
не создаёт дубль, сервис возвращает уже созданную операцию с `200` (BR-5, C9, T4).

### Сходимость остатка с журналом (по складам)

Интеграционный тест `stock-consistency`:

1. Создаёт N товаров и M складов, выполняет операции (issue/return/restock/transfer).
2. Для каждой пары `(product, warehouse)` вычисляет ожидаемый `quantity` по формуле BR-2.
3. Сравнивает с `stocks.quantity` в БД.
4. Проверяет отсутствие отрицательных остатков.

### Миграция v1→v2

При первом старте v2 над БД v1 (см. 04-database): создаётся склад по умолчанию,
`products.stock_count/initial_stock` переносятся в `stocks`, существующим операциям
проставляется `warehouse_id` склада по умолчанию. Каталог и журнал сохраняются (T7).

## Жизненный цикл остатка по складам (пример)

```
Склады: W1 (Основной), W2 (Резервный). Товар P.

1. Админ создаёт товар: POST /products { initialStock: 100, warehouseId: W1 }
   → stocks(P,W1): initialQuantity = 100, quantity = 100
   Проверка BR-2 (W1): 100 = 100 ✓

2. Сотрудник выдаёт 30 со склада W1 (issue): quantity(W1) = 70
   BR-2 (W1): 100 − 30 = 70 ✓

3. Сотрудник перемещает 40 с W1 на W2 (transfer W1→W2):
   quantity(W1) = 30, stocks(P,W2): initialQuantity = 0, quantity = 40
   BR-2 (W1): 100 − 30 − 40 = 30 ✓
   BR-2 (W2): 0 + 40 = 40 ✓
   Сумма по товару: 70 ✓ (было 70 до перемещения, BR-4)

4. Админ дозагружает 20 на W2 (restock): quantity(W2) = 60
   BR-2 (W2): 0 + 40 + 20 = 60 ✓

5. Возврат 10 на W1 (return): quantity(W1) = 40
   BR-2 (W1): 100 − 30 − 40 + 10 = 40 ✓

6. Двое одновременно перемещают по 40 с W1 на W2 (остаток W1 = 40):
   A: FOR UPDATE (40) → 40 >= 40 → W1 = 0, W2 = 100 → COMMIT
   B: FOR UPDATE (ждёт A) → видит 0 → 0 < 40 → ROLLBACK → 409 insufficient_stock
   BR-2 (W1): 100 − 30 − 40 − 40 + 10 = 0 ✓
   BR-2 (W2): 0 + 40 + 20 + 40 = 100 ✓
   Сумма по товару: 100 ✓
```

`initialQuantity` пары не меняется после создания строки — это «нулевой снэпшот» для BR-2.
Все последующие изменения остатка проходят только через операции.
