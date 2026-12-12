# 01. Доменные сущности и правила

## Сущности

### Role (Роль)

| Поле | Тип | Ограничения |
|---|---|---|
| `id` | UUID | PK, generated |
| `name` | string | unique, не пусто |
| `description` | string \| null | — |

Встроенные роли (сидер):

| name | Права |
|---|---|
| `admin` | Полный CRUD каталога (товары, категории), просмотр всех операций, просмотр дашборда |
| `employee` | Просмотр каталога, выдача, возврат, просмотр журнала, дашборд |

Роль — отдельная сущность, не enum. Пользователь ссылается на роль по `role_id` (N:1).
Это позволяет добавлять новые роли миграцией, без изменения кода.

### User (Пользователь)

| Поле | Тип | Ограничения |
|---|---|---|
| `id` | UUID | PK, generated |
| `username` | string | unique, 3–32 символа |
| `passwordHash` | string | bcrypt hash, не сериализуется в API |
| `displayName` | string | не пусто |
| `roleId` | UUID | FK → Role.id, не null |
| `isActive` | boolean | default `true`; `false` — вход запрещён |
| `createdAt` | timestamptz | — |
| `updatedAt` | timestamptz | — |

### Category (Категория)

| Поле | Тип | Ограничения |
|---|---|---|
| `id` | UUID | PK, generated |
| `name` | string | unique, 1–64 символа |
| `description` | string \| null | — |
| `createdAt` | timestamptz | — |

Удаление категории запрещено, если на неё ссылаются товары (FK `ON DELETE RESTRICT`).

### Product (Товар)

| Поле | Тип | Ограничения |
|---|---|---|
| `id` | UUID | PK, generated |
| `name` | string | 1–128, не обязательно unique (один артикул может иметь несколько позиций) |
| `sku` | string \| null | unique when not null — артикул |
| `categoryId` | UUID | FK → Category.id, не null, `ON DELETE RESTRICT` |
| `unit` | string | единица измерения: «шт», «м», «кг» и т.п., 1–16 |
| `stockCount` | integer | **`CHECK (stock_count >= 0)`**, default `0` |
| `initialStock` | integer | начальное количество на момент создания (для сверки с журналом) |
| `isActive` | boolean | default `true`; `false` — товар скрыт из выдачи, операции запрещены |
| `createdAt` | timestamptz | — |
| `updatedAt` | timestamptz | — |

### Operation (Операция)

| Поле | Тип | Ограничения |
|---|---|---|
| `id` | UUID | PK, generated |
| `idempotencyKey` | UUID | **UNIQUE**, генерируется клиентом при открытии формы |
| `type` | `issue` \| `return` \| `restock` | `issue` — выдача (− остаток), `return` — возврат сотрудника (+ остаток), `restock` — дозагрузка/поступление от администратора (+ остаток) |
| `productId` | UUID | FK → Product.id, не null |
| `userId` | UUID | FK → User.id, не null — кто выполнил операцию |
| `recipientName` | string \| null | для `issue`: кому выдан товар; для `return` — кто вернул; для `restock` — поставщик / источник |
| `quantity` | integer | `CHECK (quantity > 0)`, не null |
| `comment` | string \| null | — |
| `createdAt` | timestamptz | — |

Индексы: `(product_id, created_at DESC)` — для журнала по товару; `idempotency_key` — unique.

## Связи

```
Role  1 ──── N  User
Category  1 ──── N  Product
Product   1 ──── N  Operation
User      1 ──── N  Operation
```

## Бизнес-правила

### BR-1. Остаток не отрицательный
`products.stock_count >= 0` — гарантируется `CHECK`-constraint на уровне БД и проверкой
в транзакции выдачи перед `UPDATE` (см. **C1**, **C3**).

### BR-2. Остаток = initialStock − Σ(issue) + Σ(return) + Σ(restock)
Для любого товара в любой момент:

```
stock_count = initial_stock
            − SUM(operations.quantity WHERE type = 'issue'   AND product_id = p.id)
            + SUM(operations.quantity WHERE type = 'return'  AND product_id = p.id)
            + SUM(operations.quantity WHERE type = 'restock' AND product_id = p.id)
```

Гарантируется тем, что `stock_count` обновляется **только** в той же транзакции,
что и `INSERT` в `operations`. Отдельного API для прямого изменения остатка нет.
Автотест (интеграционный) регулярно сверяет это равенство по всем товарам.

### BR-3. Выдача не может превысить остаток
При `issue` в транзакции: `SELECT stock_count FROM products WHERE id = ? FOR UPDATE` →
если `stock_count < quantity` → `409 CONFLICT` с телом `{ error: 'insufficient_stock',
available: N, requested: M }` (см. **C1**, **C3**).

`return` и `restock` не имеют ограничения по остатку (увеличивают его).

### BR-4. Идемпотентность
`idempotency_key` — UUID, генерируется фронтендом при открытии формы выдачи/возврата
и передаётся в каждый `POST /operations/...`. UNIQUE-индекс на `operations.idempotency_key`
гарантирует, что повторный запрос с тем же ключом **не создаёт** вторую запись.
Повторный запрос возвращает **200** с уже созданной операцией (не 409) (см. **C4**, **C5**;
тест — **T4**).

### BR-5. Ролевые ограничения
- **admin**: CRUD категорий и товаров, все чтения, создание `restock` (дозагрузка).
- **employee**: чтение каталога, `POST /operations/issue`, `POST /operations/return`,
  чтение журнала, чтение дашборда. Не может создавать/редактировать/удалять товары и категории,
  не может создавать `restock` (403) (см. **C7**, **C8**).
- **Неактивный пользователь** (`isActive = false`): вход запрещён, токи не выдаются (см. **C9**).

### BR-6. Операции только для активных товаров
`POST /operations/...` возвращает `409` если `product.isActive = false` (см. **C6**).

### BR-7. Удаление товара
Удаление товара (admin) — мягкое: `isActive = false`. Жёсткое удаление недоступно,
чтобы журнал операций сохранял ссылку на товар. Удаление категории, на которую
ссылаются товары, запрещено (см. **C16**).

## Инварианты и механизмы их сохранения

Инварианты — это утверждения о данных, истинные в любой момент после любого коммита.
Они **не вычисляются** — они **сохраняются** механизмами. Проверяются тестами и агрегатами,
но не пересчитываются на лету.

### Инварианты, сохраняемые БД (PostgreSQL constraints)

| Инвариант | Механизм |
|---|---|
| `stock_count >= 0` | `CHECK (stock_count >= 0)` на `products` |
| `quantity > 0` | `CHECK (quantity > 0)` на `operations` |
| `idempotency_key` уникален | `UNIQUE (idempotency_key)` на `operations` |
| `role_id` ссылается на существующую роль | `FK → roles.id, ON DELETE RESTRICT` |
| `category_id` ссылается на существующую категорию | `FK → categories.id, ON DELETE RESTRICT` |
| `product_id` в операции ссылается на существующий товар | `FK → products.id, ON DELETE RESTRICT` |
| `user_id` в операции ссылается на существующего пользователя | `FK → users.id, ON DELETE RESTRICT` |

### Инварианты, сохраняемые приложением (NestJS)

| Инвариант | Механизм |
|---|---|
| `stock_count = initialStock − Σ(issue) + Σ(return) + Σ(restock)` | Атомарная транзакция: `UPDATE products SET stock_count = ...` и `INSERT INTO operations` в одном `COMMIT` |
| `stock_count` меняется только операциями | Нет API для прямого изменения остатка; только сервис операций пишет |
| Выдача не превышает остаток | `SELECT ... FOR UPDATE` + проверка `stock_count >= quantity` в транзакции |
| Операция только для активных товаров | Проверка `product.isActive` в транзакции перед `INSERT` |
| `restock` создаёт только admin | Проверка роли в сервисе операций |
| Неактивный пользователь не может работать | Проверка `isActive` при валидации токена |

### Проверки в коде (рантайм) — C-инварианты

Каждый инвариант проверяется на **самой внешней границе**, где это возможно:

1. **DTO-валидация** (422) — формат/тип/диапазон
2. **Guard по роли/токену** (401/403) — авторизация
3. **Сервис до транзакции** (404/409) — существование и уникальность
4. **Внутри транзакции** (409) — конкурентно-чуткие проверки

БД-`CHECK`/`UNIQUE`/`FK` — **последний барьер** (defence in depth), не первичный.
Если запрос дошёл до BД-constraint, это дефект кода (500), а не ожидаемый путь.

| # | Инвариант | Где | Ошибка | Стена |
|---|---|---|---|---|
| C1 | `stockCount >= 0` после `issue` | Транзакция, после `FOR UPDATE`, перед `UPDATE` | 409 `insufficient_stock` | 4 |
| C2 | `quantity > 0`, целое | DTO-валидация `POST /operations/*` | 422 | 1 |
| C3 | `quantity <= stockCount` (только `issue`) | Транзакция, после `FOR UPDATE` | 409 `insufficient_stock` | 4 |
| C4 | `idempotencyKey` — валидный UUID | DTO-валидация | 422 | 1 |
| C5 | `idempotencyKey` уникален → идемпотентный повтор | Сервис: `SELECT … WHERE idempotency_key = ?`; при 23505 — вернуть существующую | 200 | 3+4 |
| C6 | `product.isActive === true` | Транзакция, после загрузки товара | 409 `product_inactive` | 4 |
| C7 | `userId` = текущий пользователь из токена (не из body) | Сервис операций | 403 | 2 |
| C8 | `restock` только `admin` | `RolesGuard` + сервис | 403 | 2 |
| C9 | `user.isActive === true` | Guard валидации токена / login | 401/403 | 2 |
| C10 | `type ∈ {issue, return, restock}` | DTO-валидация (`as const` объект) | 422 | 1 |
| C11 | `recipientName` обязателен для `issue`, опционален для `return`/`restock` | DTO-валидация с учётом `type` | 422 | 1 |
| C12 | `sku` unique when not null | Сервис `POST/PUT /products`: `SELECT … WHERE sku = ?` | 409 `sku_taken` | 3 |
| C13 | `category.name` unique | Сервис категорий | 409 `category_taken` | 3 |
| C14 | `username` unique, 3–32 символа | DTO + сервис при создании пользователя | 409/422 | 1+3 |
| C15 | `product`/`category` существуют по `id` | Сервис: загрузка сущности | 404 | 3 |
| C16 | Нельзя удалить категорию, на которую ссылаются товары | Сервис `DELETE /categories`: `count(*) FROM products WHERE category_id = ?` | 409 `category_in_use` | 3 |

### Проверки тестами — T-инварианты

Свойства, которые нельзя проверить в рантайм-коде одного запроса; требуются тесты или аудит.

| # | Инвариант | Почему только тест | Как |
|---|---|---|---|
| T1 | `stockCount = initialStock − Σ(issue) + Σ(return) + Σ(restock)` (BR-2) | Свойство всей истории, не одного запроса | Интеграционный тест `stock-consistency.test.ts` |
| T2 | `stockCount` меняется только операциями | Требует анализа всех точек записи | Статический обзор кода + отсутствие API + тест |
| T3 | Конкурентность: 2 потока, 1 единица → один 200, один 409 | Нужно запустить два потока одновременно | Интеграционный конкурентный тест |
| T4 | Идемпотентность: 2 запроса с одним key → 1 операция, оба 200 | Нужен повторный запрос | Интеграционный тест |
| T5 | Миграция `v1→v2` без потери данных | Свойство процесса развёртывания | Сценарий: v1 + данные → v2 → сверка |

### Что **вычисляется** по БД (не инварианты)

- **Интеграционный тест** `stock-consistency.test.ts` — после операций вычисляет ожидаемый
  `stock_count` по формуле BR-2 из журнала и сравнивает с реальным. Это проверка,
  а не механизм сохранения.
- **Дашборд** — агрегаты (сумма остатков, топ выдачи, активность) вычисляются по запросу
  для представления. Не влияют на состояние.
- **Опциональный триггер БД** `verify_stock_invariant(product_id)` — не используется в v1;
  дублирует проверку в приложении и усложняет отладку.

### Почему не «вычисляем по БД»

Если бы `stock_count` вычислялся на лету как `SELECT SUM(...) FROM operations`:
1. Каждая запись каталога требовала бы агрегатный запрос по журналу — медленно.
2. Конкурентная выдача решалась бы блокировкой на строках `operations`, а не на одной
   строке `products` — хрупко.
3. Нет чёткой точки неконсистентности: «вычисление» — это snapshot, а не состояние.

**Решение:** материализованный `stock_count` + атомарная транзакция в приложении.
БД гарантирует локальные ограничения (`CHECK`, `UNIQUE`, `FK`), приложение — согласованность
между `stock_count` и журналом.

## Сложное место — модель поведения

### Конкурентная выдача последней единицы
Применимо только к `issue` (единственный тип, уменьшающий остаток). `return` и `restock`
остаток увеличивают — конфликта «последней единицы» нет.

```
Товар: stock_count = 1

Поток A: BEGIN → SELECT stock_count FOR UPDATE (1) → UPDATE stock_count = 0 → INSERT op → COMMIT
Поток B: BEGIN → SELECT stock_count FOR UPDATE (блокируется, ждёт A)
         → после COMMIT A: видит stock_count = 0 → 0 < 1 → ROLLBACK → 409
```
Один получает, второй — понятный отказ с кодом `insufficient_stock`.

### Двойной клик
Фронтенд генерирует `idempotency_key = crypto.randomUUID()` при **открытии формы**
(не при клике). Оба клика отправляют одинаковый key. UNIQUE-индекс отклоняет
второй `INSERT`; сервис возвращает уже созданную операцию с `200`.

### Сходимость остатка с журналом
Интеграционный тест `stock-consistency.test.ts`:
1. Создаёт N товаров, выполняет M операций (issue + return + restock).
2. Для каждого товара вычисляет ожидаемый остаток по формуле BR-2.
3. Сравнивает с `stock_count` в БД.
4. Проверяет, что `CHECK` constraint не был нарушен (нет отрицательных остатков).

## Жизненный цикл остатка (пример)

```
1. Админ создаёт товар: POST /products { name: "Винт М6", initialStock: 100 }
   → products: stockCount = 100, initialStock = 100
   → operations: пусто
   Проверка BR-2: 100 − 0 + 0 + 0 = 100 ✓

2. Сотрудник выдаёт 30 (issue): stockCount = 70
   Проверка BR-2: 100 − 30 + 0 + 0 = 70 ✓

3. Сотрудник выдаёт 40 (issue): stockCount = 30
   Проверка BR-2: 100 − 70 + 0 + 0 = 30 ✓

4. Сотрудник принимает возврат 10 (return): stockCount = 40
   Проверка BR-2: 100 − 70 + 10 + 0 = 40 ✓

5. Админ дозагружает 50 (restock): stockCount = 90
   Проверка BR-2: 100 − 70 + 10 + 50 = 90 ✓

6. Двое одновременно просят по 45 (issue, остаток 90):
   A: BEGIN → FOR UPDATE (90) → 90 >= 45 → UPDATE stock_count = 45 → COMMIT
   B: BEGIN → FOR UPDATE (ждёт A) → видит 45 → 45 >= 45 → UPDATE stock_count = 0 → COMMIT
   → оба прошли, stockCount = 0
   Проверка BR-2: 100 − 160 + 10 + 50 = 0 ✓

7. Третий просит 1 (issue, остаток 0):
   C: BEGIN → FOR UPDATE (0) → 0 < 1 → ROLLBACK → 409 insufficient_stock
   Проверка BR-2: 100 − 160 + 10 + 50 = 0 ✓ (не изменилось)
```

`initialStock` не меняется никогда после создания — это «нулевой снэпшот» для формулы BR-2.
Все последующие изменения остатка проходят только через операции (issue/return/restock).
