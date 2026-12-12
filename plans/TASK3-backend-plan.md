# План: TASK3 — Бэкенд «Склад» (полная реализация API)

## Цель

Реализовать **все** методы бэкенда согласно `specs/` (домен, контракты API, БД, NFR).
Миграции и сидеры должны выполняться **при старте бэкенда** после подключения к БД.
Definition of Done: все методы реализованы; команды `build` / `start` / `dev` / `test` / `lint`
из `package.json` проходят успешно.

## Текущее состояние (скелет TASK2)

Уже есть:

- Сущности `src/entities/*` (role, user, category, product, operation).
- Миграции `001–005` (обратимые, CHECK / UNIQUE / FK / индексы).
- Сидер только ролей `001-roles.ts` (идемпотентный upsert по `name`).
- Каркасные модули `auth` / `categories` / `products` / `operations` / `dashboard`.
- `main.ts`: global prefix `/api`, `ValidationPipe`, Swagger `/api/docs`.
- Unit-тест `stock-delta.spec.ts` (3 теста).

## Разрывы (gap-анализ) — что требует разработки

### 1. Инфраструктура и старт приложения

- **Нет единого формата ошибок.** `specs/02-api.md` требует тело
  `{ error, message, details?, idempotencyKey?, timestamp }` для всех 4xx/5xx.
  Сейчас Nest отдаёт свой формат (`statusCode/message/error`).
- **Нет `timestamp`** и проброса `idempotencyKey` в тело ответа.
- **`validation_failed` (422)** — сейчас `ValidationPipe` отдаёт `400`.
- **Миграции/сидеры не запускаются при старте** — `docker-compose` и `pnpm start`
  только поднимают процесс; README предлагает запускать вручную. Требуется авто-прогон
  миграций → сидеров после подключения к БД.
- **`db/init/01-create-databases.sql`** создаёт только `warehouse`; тестовая БД
  `warehouse_test` (нужна интеграционным тестам) не создаётся.

### 2. Auth (полноценный JWT)

- Сейчас `login` возвращает фейковые токены и **жёстко `role: 'admin'`**; `refresh` —
  заглушка; `me` — без проверки токена.
- Нужно: `JwtModule` (access TTL 15m / refresh TTL 7d, разные секреты), реальная подпись
  и верификация, ротация refresh, роль из связи `user.role`.
- Нужны **guards**: `JwtAuthGuard` (проверка Bearer + `isActive`, C9), `RolesGuard`
  (C8), декораторы `@Public()`, `@Roles()`, `@CurrentUser()`.
- `passwordHash` не должен сериализоваться (сейчас модели отдаются как есть).

### 3. Categories

- Нет DTO-валидации (`name` 1–64).
- В списке нет `productCount`, нет поиска по `name`, нет `sortBy`/`sortDir`.
- Нет ролевого ограничения (запись — только admin).
- `DELETE` должен отдавать `204`, сейчас — объект.
- Не маппится DB-конфликт `UNIQUE` → `409 category_taken`.

### 4. Products

- Нет DTO-валидации (`initialStock >= 0`, `unit` 1–16 и т.д.).
- Список: не применяется `isActive=true` по умолчанию, не скрывается `initialStock`,
  нет `sortBy`/`sortDir`, ответ — «сырая» модель вместо `ProductListItem`.
- Карточка: **нет `totals`** (issued/returned/restocked) — агрегат по `operations`.
- `create`/`update` не проверяют существование `categoryId` → должно быть `404 not_found`.
- Нет ролевого ограничения (запись — только admin).
- `soft-delete` возвращает корректный shape `{ id, isActive: false }` — ок.

### 5. Operations

- Нет DTO-валидации: `quantity` int > 0 (C2), `productId` uuid, `recipientName` обязателен
  для `issue` (C11), `type` из набора (C10), `Idempotency-Key` обязателен и валидный UUID (C4).
- Нет ролевых ограничений: `issue`/`return` — employee+admin; `restock` — только admin (C8, 403).
- `userId` берётся из `req.user?.id ?? 'unknown'` — нужен реальный пользователь из токена (C7).
- Идемпотентный повтор должен отдавать **200** (не 201) с существующей операцией.
- Ответ не маппится в контрактный shape (`product {id,name}`, `user {id,displayName}`).
- **Маршрут** `GET /products/:productId/operations` (так его зовёт фронтенд и specs) —
  сейчас реализован как `GET /operations/by-product/:productId`.
  **Решение (согласовано):** новый путь `GET /products/:productId/operations`;
  старый `GET /operations/by-product/:productId` удалить.
- `GET /operations`: нет фильтров `from`/`to`, нет `include` product/user, ответ
  `{items,total}` вместо `{items, meta}`.
- Транзакция `FOR UPDATE` + предпроверка идемпотентности + перехват `23505` уже есть — сохраняем.

### 6. Dashboard

- `summary`: `operationsByType` захардкожен `{0,0,0}`; `lastUpdatedAt` — `now()` вместо факта.
- `topIssued`: заглушка (пустой массив) — нужен агрегат по периоду `24h|7d|30d|all`.
- `activity`: заглушка — нужен список последних операций по периоду.

### 7. Демо-данные (сидеры)

Есть только роли. Нужно (идемпотентно, фиксированные UUID/натуральные ключи):

- `002-users` — admin (`admin123`) + employee1/employee2 (`emp123`), bcrypt cost 10.
- `003-categories` — 5–6 категорий.
- `004-products` — 50+ товаров, разные `initialStock`, часть с `sku`.
- `005-operations` — 20+ операций (issue/return/restock), **транзакционно** обновляющих
  `stock_count`, чтобы сразу выполнялось BR-2.

### 8. Тесты

- `vitest.config.ts` включает только `src/**/*.spec.ts` — **интеграционные `*.test.ts`
  не подхватываются**.
- Нет тестовой инфраструктуры (миграции на `warehouse_test`, сиды, truncate).
- Нет интеграционных тестов сложного места: **T1** (stock-consistency), **T3**
  (конкурентная выдача), **T4** (идемпотентность), а также CRUD/поиск/роли/soft-delete/
  `category_in_use`.

### 9. Документация и журнал

- `README.md` (публичное поведение), `WORKLOG.md`, `PROMPTS.md` — по мере работы.

## Проектные решения

- **Старт-раннер миграций/сидеров**: сервис в `src/database/` на базе `umzug`
  (direct dependency), две очереди — миграции (таблица `SequelizeMeta`) и сидеры
  (таблица `SequelizeData`), совместимо с `sequelize-cli`. Пути резолвятся как
  `path.resolve(__dirname, '..', 'migrations' | 'seeders')` — работает и в `dist/`,
  и в тестах (`src/`). Запуск в `main.ts` до `app.listen()`; при ошибке — процесс падает
  с понятным логом.
- **Единый формат ошибок**: глобальный `AllExceptionsFilter` (catch-all) + кастомный
  `exceptionFactory` у `ValidationPipe` → `422 validation_failed`. Маппинг
  `UniqueConstraintError` → 409, `ForeignKeyConstraintError` → 409/404, прочее → 500
  `internal_error`. В тело добавляется `timestamp`; `idempotencyKey` — из заголовка запроса.
- **Auth без passport**: guard на `JwtService` (пакеты `@nestjs/jwt` уже есть), чтобы не
  добавлять `passport`/`passport-jwt`. Guard'ы регистрируются глобально (`APP_GUARD`):
  сначала `JwtAuthGuard` (кроме `@Public()`), затем `RolesGuard`.
- **Response shaping**: явные mapper-функции в каждом сервисе формируют контрактные
  shape из `frontend/src/types/api.ts` (зеркало `specs/02-api.md`). `passwordHash`
  не покидает бэкенд.
- **Общая пагинация**: `PaginationQueryDto` (`page`, `pageSize ≤ 100`, `sortBy`, `sortDir`)
  + `buildPagedMeta`, применяется в products/categories/operations.
- **Динамический статус операций**: `@Res({ passthrough: true })` — `201` при создании,
  `200` при идемпотентном повторе.

### Цепочка обработки запроса

```mermaid
flowchart LR
  A[HTTP запрос] --> B[AllExceptionsFilter]
  A --> C[ValidationPipe 422]
  A --> D[JwtAuthGuard 401]
  D --> E[RolesGuard 403]
  E --> F[Controller]
  F --> G[Service + транзакция]
  G --> H[Mapper -> контрактный ответ]
```

## Шаги (todo)

1. Инфраструктура ошибок: `AllExceptionsFilter`, `ValidationPipe` factory, `timestamp`.
2. Старт-раннер миграций и сидеров (`umzug`), подключение в `main.ts`.
3. Auth: `JwtModule`, реальные login/refresh/me, `JwtAuthGuard`, `RolesGuard`,
   декораторы `@Public` / `@Roles` / `@CurrentUser`, глобальная регистрация guards.
4. Общие DTO пагинации + mapper/meta-хелперы.
5. Categories: DTO, `productCount`, поиск/сортировка, 204 на delete, роли, 409-маппинг.
6. Products: DTO, список с фильтрами и default `isActive`, карточка с `totals`,
   проверка категории, роли, soft-delete.
7. Operations: DTO с учётом типа, `Idempotency-Key` (UUID), роли, `userId` из токена,
   200 при повторе, контрактный shape, маршрут `GET /products/:productId/operations`,
   `GET /operations` с фильтрами `from`/`to` и meta.
8. Dashboard: `summary` (operationsByType, lastUpdatedAt), `topIssued`, `activity`.
9. Сидеры: users, categories, products, operations (идемпотентно, BR-2 консистентно).
10. Тесты: vitest config (`*.test.ts`), setup тест-БД, unit (DTO/фильтр/idempotency),
    интеграционные T1/T3/T4 + CRUD/поиск/роли/soft-delete/category_in_use.
11. Создание `warehouse_test` в init-SQL (и/или проверка доступности тест-БД).
12. Прогон всех команд `build` / `start` / `dev` / `test` / `lint`; фиксы.
13. Обновить `README.md` (запуск, логины, проверка сложного места), `WORKLOG.md`, `PROMPTS.md`.

## Definition of Done

- Все endpoints из `specs/02-api.md` реализованы и соответствуют контракту.
- Миграции и сидеры выполняются при старте бэкенда после подключения к БД; повторный
  запуск идемпотентен.
- Сложное место покрыто автотестами (T1, T3, T4).
- Команды `pnpm build`, `pnpm start`, `pnpm dev`, `pnpm test`, `pnpm lint` — зелёные.
- Обновлены README / WORKLOG / PROMPTS.

## Вне рамок TASK3 (согласовано)

- GitHub Actions CI (упомянут в `specs/05-nfr.md`) — **вынести отдельной задачей**.
- Полная переработка фронтенда (страницы, hooks) — отдельная задача.
