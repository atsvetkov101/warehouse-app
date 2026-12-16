# Архитектура проекта «Склад»

> **Версия: v2** · Статус: ✅ релиз · Предшественник: v1
> Реестр версий: [`docs/versions.md`](./docs/versions.md)

Документ описывает архитектуру full-stack приложения «Склад»: назначение, стек,
структуру слоёв, ключевые потоки данных, сквозные механизмы и инфраструктуру.
Основа — фактический код репозитория и спецификация в [`specs/v2/`](./specs/v2/PROJECT.md) — **v2**
(поддержка нескольких складов). Базовая версия — **v1** ([`specs/`](./specs/PROJECT.md)).

---

## 1. Обзор

Приложение «Склад» — это **монорепозиторий** (pnpm workspace) из трёх частей:

| Часть        | Технологии                                                          | Назначение                                  |
| ------------ | ------------------------------------------------------------------- | ------------------------------------------- |
| **Backend**  | Node.js 24, NestJS 12, TypeScript, Sequelize 6, `@nestjs/sequelize` | REST API + Swagger + бизнес-логика          |
| **Frontend** | React 18, Vite 6, TanStack Query 5, Zustand 5, React Router 7, Zod  | SPA: каталог, операции, дашборд, вход       |
| **Database** | PostgreSQL 16 (`postgres:16-alpine`)                                | Хранилище, constraints, персистентность     |

Тип системы: **SPA + stateless REST API + SQL-хранилище**, разворачивается одной
командой `docker compose up`. Авторизация — JWT (access + refresh), роли — `admin`
и `employee`. Ключевая особенность («сложное место») — корректная конкурентная
выдача **со склада**, идемпотентность операций, сходимость остатка **по складам**,
атомарное **перемещение между складами** и **миграция данных v1→v2** без потери данных.

Источники: [`README.md`](./README.md), [`specs/v2/PROJECT.md`](./specs/v2/PROJECT.md).

---

## 2. Контекст системы (C4-L1)

```mermaid
flowchart LR
    admin[Администратор] -->|каталог, категории, restock| sys[Приложение Склад]
    employee[Сотрудник] -->|выдача, возврат, журнал| sys
    sys -->|SQL| db[(PostgreSQL 16)]
```

**Акторы:**

- **Администратор** — полный CRUD каталога (товары, категории) и **складов**,
  дозагрузка (`restock`), просмотр операций и дашборда.
- **Сотрудник** — просмотр каталога, выдача (`issue`), возврат (`return`) и
  **перемещение** (`transfer`) между складами, просмотр журнала и дашборда.
  Не может менять каталог/склады и создавать `restock`.

**Внешние системы:**

- **PostgreSQL 16** — единственный источник состояния; доступ через Sequelize.

> Процесс развёртывания, публикация образов и актор-разработчик/DevOps вынесены
> на deployment-представление (C4-L3) в раздел 9.

---

## 3. Контейнеры (C4-L2)

```mermaid
flowchart TB
    subgraph client[Браузер]
        spa[SPA React]
    end
    subgraph docker[docker compose]
        fe[frontend: nginx + статика SPA]
        be[backend: NestJS REST API]
        pg[(db: PostgreSQL 16)]
    end
    spa -->|HTTP /api| fe
    fe -->|proxy_pass /api| be
    be -->|SQL через Sequelize| pg
    be -->|Swagger /api/docs| spa
```

| Контейнер     | Порт | Роль                                                              |
| ------------- | ---- | ----------------------------------------------------------------- |
| `frontend`    | 8080 | nginx: отдаёт SPA, проксирует `/api/` на backend                  |
| `backend`     | 3000 | NestJS: REST API (`/api`), Swagger (`/api/docs`), миграции+сидеры |
| `db`          | 5432 | PostgreSQL 16, volume `pgdata` для персистентности                |

Разделение обеспечивает **stateless backend**: всё состояние — в PostgreSQL,
поэтому backend масштабируется горизонтально. Nginx-проксирование `/api/`
убирает CORS в проде и делает origin единым.

Конфигурация: [`docker-compose.yml`](./docker-compose.yml:1),
[`frontend/nginx.conf`](./frontend/nginx.conf:7).

---

## 4. Backend: слои и компоненты

Backend построен по модульной архитектуре NestJS. Слои выстроены от внешней
границы (HTTP) к ядру (домен/БД).

```mermaid
flowchart TB
    http[HTTP-запрос] --> prefix[Global prefix /api]
    prefix --> guards[Глобальные Guard: JwtAuthGuard, RolesGuard]
    guards --> pipe[Global ValidationPipe DTO 422]
    pipe --> controller[Controller]
    controller --> service[Service бизнес-логика]
    service --> entity[Sequelize entity]
    entity --> db[(PostgreSQL)]
    service -.ошибки.-> filter[AllExceptionsFilter единый формат]
```

### 4.1 Точка входа и корневой модуль

- [`main.ts`](./backend/src/main.ts:11) — bootstrap: глобальный префикс `api`,
  `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`),
  глобальный `AllExceptionsFilter`, CORS, запуск миграций/сидеров,
  Swagger на `/api/docs`, слушание `PORT`.
- [`app.module.ts`](./backend/src/app.module.ts:21) — корневой модуль:
  `ConfigModule` (глобально), `JwtModule` (глобально, access-секрет),
  `SequelizeModule.forRootAsync` (парсинг `DATABASE_URL`, модели, `synchronize: false`),
  подключение доменных модулей и регистрация **глобальных** `JwtAuthGuard` +
  `RolesGuard` через `APP_GUARD`.

### 4.2 Доменные модули

| Модуль         | Файлы                                                                 | Ответственность                                                  |
| -------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `auth`         | [`auth.service.ts`](./backend/src/auth/auth.service.ts:41)            | login / refresh / me, выпуск JWT, проверка `isActive`            |
| `categories`   | [`categories.controller.ts`](./backend/src/categories/categories.controller.ts:1) | CRUD категорий, `productCount`, защита от удаления занятой |
| `products`     | [`products.controller.ts`](./backend/src/products/products.controller.ts:1)       | каталог: список/поиск/фильтры (по складу), карточка, CRUD, soft-delete |
| `warehouses`   | [`warehouses.controller.ts`](./backend/src/warehouses/warehouses.controller.ts:1) | CRUD складов (запись — admin), остатки склада, `warehouse_not_empty` |
| `operations`   | [`operations.service.ts`](./backend/src/operations/operations.service.ts:48)      | issue/return/restock/transfer в транзакции, идемпотентность, журналы |
| `dashboard`    | [`dashboard.service.ts`](./backend/src/dashboard/dashboard.service.ts:1)          | summary, top-issued, activity (разрез по складу)           |

### 4.3 Сквозные компоненты (`common/`)

| Компонент              | Файл                                                              | Назначение                                     |
| ---------------------- | ---------------------------------------------------------------- | ---------------------------------------------- |
| `JwtAuthGuard`         | [`jwt-auth.guard.ts`](./backend/src/common/guards/jwt-auth.guard.ts:29) | проверка access-токена и `isActive` (C9)  |
| `RolesGuard`           | [`roles.guard.ts`](./backend/src/common/guards/roles.guard.ts:1)  | проверка роли по `@Roles`                      |
| `@Public` / `@Roles` / `@CurrentUser` | [`common/decorators/`](./backend/src/common/decorators) | декларативные метаданные доступа |
| `AllExceptionsFilter`  | [`all-exceptions.filter.ts`](./backend/src/common/filters/all-exceptions.filter.ts:1) | единый формат ошибок |
| `validation-exception.factory` | [`validation-exception.factory.ts`](./backend/src/common/validation/validation-exception.factory.ts:1) | `422 validation_failed` для DTO |
| `Paged` / `pagination-query.dto` | [`common/pagination/`](./backend/src/common/pagination/paged.ts:1) | стандартная пагинация и мета |
| `sequelize-errors`     | [`sequelize-errors.ts`](./backend/src/common/database/sequelize-errors.ts:1) | перехват UNIQUE/CHECK/FK → 409/404 |

### 4.4 Данные: сущности, миграции, сидеры

- **Сущности** (Sequelize-модели) в [`backend/src/entities/`](./backend/src/entities):
  [`role.ts`](./backend/src/entities/role.ts:1), [`user.ts`](./backend/src/entities/user.ts:1),
  [`category.ts`](./backend/src/entities/category.ts:1),
  [`product.ts`](./backend/src/entities/product.ts:1),
  [`warehouse.ts`](./backend/src/entities/warehouse.ts:1),
  [`stock.ts`](./backend/src/entities/stock.ts:1),
  [`operation.ts`](./backend/src/entities/operation.ts:1).
- **Миграции** `001–010` в [`backend/src/migrations/`](./backend/src/migrations) — обратимые,
  с `CHECK`/`UNIQUE`/`FK`/индексами. v1 — `001–005`; v2 — `006–010` (склады, остатки,
  `warehouse_id`/`target_warehouse_id`, миграция данных v1→v2).
- **Сидеры** в [`backend/src/seeders/`](./backend/src/seeders) — роли, пользователи,
  категории, товары, склады, остатки, операции (идемпотентно).
- **Старт-раннер** [`run-migrations.ts`](./backend/src/database/run-migrations.ts:1) —
  `umzug` применяет миграции (таблица `SequelizeMeta`) и сидеры (таблица `SequelizeData`)
  при старте после подключения к БД. Реестр — [`migrations.registry.ts`](./backend/src/database/migrations.registry.ts:1).
  Механизм проверки миграции — [`migration-verify.ts`](./backend/src/database/migration-verify.ts:1).

> Миграции и сидеры выполняются **автоматически при старте backend**, поэтому
> `docker compose up` в чистом окружении сразу даёт рабочую БД с демо-данными, а запуск
> v2 над БД v1 применяет **миграцию данных v1→v2** (миграции `006`–`010`).

---

## 5. Frontend: слои и компоненты

Frontend — SPA на React 18. Поток данных однонаправленный: контракт-типы →
HTTP-клиент → endpoint-функции → хуки TanStack Query → страницы/компоненты.

```mermaid
flowchart TB
    contract[Контракт-типы api.ts + Zod api.schemas.ts]
    client[HTTP-клиент client.ts: Bearer, refresh-401, Zod-валидация]
    endpoints[endpoint-функции endpoints.ts]
    hooks[Хуки TanStack Query: use-products, use-operations, use-dashboard, use-categories]
    pages[Страницы pages/]
    components[Компоненты components/]
    store[Zustand auth-store + auth-bridge]
    contract --> client --> endpoints --> hooks --> pages --> components
    store <--> client
```

### 5.1 Контракт и валидация на границе

- [`types/api.ts`](./frontend/src/types/api.ts:1) — типизированное зеркало
  [`specs/02-api.md`](./specs/02-api.md) (единый источник контракта бэк↔фронт).
- [`types/api.schemas.ts`](./frontend/src/types/api.schemas.ts:1) — Zod-схемы
  для валидации ответов и нормализации ошибок на границе «внешние данные → домен».

### 5.2 HTTP-клиент и аутентификация

- [`api/client.ts`](./frontend/src/api/client.ts:61) — обёртка `fetch`: добавляет
  `Authorization: Bearer`, `Idempotency-Key`, **прозрачно обновляет токен при 401**
  и повторяет запрос, нормализует ошибки в `ApiErrorClass`, валидирует ответ Zod-схемой.
- [`api/auth-bridge.ts`](./frontend/src/api/auth-bridge.ts:1) — разрывает циклическую
  зависимость `client ↔ store`: клиент читает токен и просит refresh/logout через мост.
- [`stores/auth-store.ts`](./frontend/src/stores/auth-store.ts:1) — Zustand-store:
  пользователь, токены (персистентность в localStorage), `bootstrap`, refresh, logout.

### 5.3 Роутинг и защита маршрутов

- [`App.tsx`](./frontend/src/App.tsx:28) — `QueryClientProvider`, `ToastProvider`,
  `BrowserRouter`, `AuthBootstrap` и маршруты.
- [`components/guards.tsx`](./frontend/src/components/guards.tsx:7) — `AuthBootstrap`
  (проверка сессии через `GET /auth/me`), `ProtectedRoute` (только авторизованные),
  `RoleRoute` (зона по роли).

### 5.4 Страницы и хуки

| Маршрут            | Страница                                                       | Роль         |
| ------------------ | -------------------------------------------------------------- | ------------ |
| `/login`           | [`login-page.tsx`](./frontend/src/pages/login-page.tsx:1)      | публичный    |
| `/`                | [`catalog-page.tsx`](./frontend/src/pages/catalog-page.tsx:1)  | все          |
| `/products/:id`    | [`product-detail-page.tsx`](./frontend/src/pages/product-detail-page.tsx:1) | все |
| `/operations`      | [`operations-page.tsx`](./frontend/src/pages/operations-page.tsx:1) | все   |
| `/dashboard`       | [`dashboard-page.tsx`](./frontend/src/pages/dashboard-page.tsx:1) | все     |
| `/products/new`, `/products/:id/edit` | [`product-form-page.tsx`](./frontend/src/pages/product-form-page.tsx:1) | admin |
| `/warehouses`      | [`warehouses-page.tsx`](./frontend/src/pages/warehouses-page.tsx:1) | admin |
| `/categories`      | [`categories-page.tsx`](./frontend/src/pages/categories-page.tsx:1) | admin |

Данные забираются через хуки [`hooks/`](./frontend/src/hooks): `use-products`,
`use-operations`, `use-dashboard`, `use-categories`, `use-warehouses`; ключи кэша —
[`query-keys.ts`](./frontend/src/hooks/query-keys.ts:1). Активный склад хранится в
Zustand-сторе [`warehouse-store.ts`](./frontend/src/stores/warehouse-store.ts:1) и влияет на
каталог, карточку товара, журнал и дашборд.

---

## 6. Домен и модель данных

```mermaid
erDiagram
    ROLE ||--o{ USER : has
    CATEGORY ||--o{ PRODUCT : groups
    PRODUCT ||--o{ STOCK : stored_as
    WAREHOUSE ||--o{ STOCK : holds
    PRODUCT ||--o{ OPERATION : logs
    USER ||--o{ OPERATION : performs
    WAREHOUSE ||--o{ OPERATION : source
    WAREHOUSE ||--o{ OPERATION : target
```

| Сущность    | Ключевые поля                                                                 | Ограничения                                             |
| ----------- | ----------------------------------------------------------------------------- | ------------------------------------------------------- |
| `Role`      | `name` (admin/employee), `description`                                        | `name` UNIQUE                                           |
| `User`      | `username`, `passwordHash`, `displayName`, `roleId`, `isActive`               | `username` UNIQUE, FK → Role                            |
| `Category`  | `name`, `description`                                                         | `name` UNIQUE                                           |
| `Product`   | `name`, `sku`, `categoryId`, `unit`, `isActive`                               | `sku` UNIQUE (частичный), FK → Category                 |
| `Warehouse` | `name`, `code`, `address`, `isActive`                                         | `name`/`code` UNIQUE, `CHECK` длины                     |
| `Stock`     | `productId`, `warehouseId`, `quantity`, `initialQuantity`                     | `UNIQUE (product_id, warehouse_id)`, `CHECK quantity >= 0`, FK |
| `Operation` | `idempotencyKey`, `type`, `productId`, `userId`, `warehouseId`, `targetWarehouseId`, `quantity` | `idempotencyKey` UNIQUE, `CHECK quantity > 0`, FK |

- Все PK — `UUID`, генерируются приложением; имена в БД — `snake_case`
  (`define: { underscored: true }`, см. [`app.module.ts`](./backend/src/app.module.ts:46)).
- Все FK — `ON DELETE RESTRICT` (защита ссылочной целостности журнала).
- **Остаток по складу:** хранится в `stocks` на пару `(product_id, warehouse_id)` и меняется
  только транзакцией операций, а не вычисляется из журнала на лету. Из `products` в v2
  удалены денормализованные `stock_count`/`initial_stock`.
- **Типы операций:** `issue`, `return`, `restock`, `transfer`. У каждой операции есть
  `warehouse_id`; для `transfer` — ещё `target_warehouse_id` (склад-получатель).
- Инвариант сходимости (BR-2/BR-3) — по паре `(product, warehouse)`:
  `quantity = initial_quantity − Σissue + Σreturn + Σrestock ± transfer`.
- Перемещение (BR-4) сохраняет суммарное количество по товару.

Полное описание: [`specs/v2/01-domain.md`](./specs/v2/01-domain.md),
[`specs/v2/04-database.md`](./specs/v2/04-database.md).

---

## 7. Ключевые потоки

### 7.1 Логин и прозрачный refresh

```mermaid
sequenceDiagram
    participant U as Пользователь
    participant SPA as SPA
    participant API as Backend
    participant DB as PostgreSQL
    U->>SPA: ввод логина и пароля
    SPA->>API: POST /api/auth/login
    API->>DB: найти user + role
    API->>API: bcrypt.compare, проверка isActive
    API-->>SPA: access 15 мин + refresh 7 дней + user
    SPA->>SPA: сохранить токены в Zustand store
    Note over SPA,API: позже, при 401 на любом запросе
    SPA->>API: POST /api/auth/refresh
    API-->>SPA: новая пара токенов
    SPA->>API: повтор исходного запроса с новым access
```

Реализация: [`auth.service.ts`](./backend/src/auth/auth.service.ts:41),
[`client.ts`](./frontend/src/api/client.ts:67),
[`auth-bridge.ts`](./frontend/src/api/auth-bridge.ts:28).

### 7.2 Операция на складе (issue) в транзакции

```mermaid
sequenceDiagram
    participant SPA as SPA
    participant API as OperationsService
    participant DB as PostgreSQL
    SPA->>API: POST /api/operations/issue + warehouseId + Idempotency-Key
    API->>DB: BEGIN
    API->>DB: SELECT ... FROM operations WHERE idempotency_key = key
    alt операция уже есть
        API-->>SPA: 200 существующая операция
    else новой нет
        API->>DB: SELECT stocks (product, warehouse) FOR UPDATE
        API->>API: проверка isActive товара/склада и stocks.quantity >= quantity
        API->>DB: UPDATE stocks quantity - quantity
        API->>DB: INSERT INTO operations (warehouse_id)
        API->>DB: COMMIT
        API-->>SPA: 200 новая операция
    end
```

Реализация: [`operations.service.ts`](./backend/src/operations/operations.service.ts:1).
Расчёт дельты остатка — чистая функция [`stock-delta.ts`](./backend/src/operations/stock-delta.ts:1).

### 7.5 Перемещение между складами (transfer)

```
BEGIN
  -- идемпотентность (как в 7.2)
  -- блокировка ДВУХ строк stocks в детерминированном порядке (по warehouse_id)
  SELECT quantity FROM stocks WHERE (product_id, source) FOR UPDATE
  SELECT quantity FROM stocks WHERE (product_id, target) FOR UPDATE
  -- нехватка на источнике → ROLLBACK, 409 insufficient_stock (ни одна строка не изменена)
  UPDATE stocks SET quantity = quantity - qty WHERE (product_id, source)
  UPSERT stocks SET quantity = quantity + qty WHERE (product_id, target)
  INSERT INTO operations (type='transfer', warehouse_id=source, target_warehouse_id=target)
COMMIT
```

Одна транзакция и детерминированный порядок блокировки дают **атомарность** (BR-4) и
защиту от дедлока при встречных перемещениях. Проверяется тестами T5/T6
([`transfer.test.ts`](./backend/test/transfer.test.ts:1)).

### 7.6 Миграция данных v1→v2

```mermaid
sequenceDiagram
    participant OP as Оператор
    participant BE as Backend (startup)
    participant DB as PostgreSQL
    OP->>BE: docker compose up (v2 над БД v1)
    BE->>DB: umzug применяет миграции 006–010
    DB->>DB: 009: создать склад MAIN, перенести остатки v1 в stocks, проставить warehouse_id
    DB->>DB: 010: warehouse_id NOT NULL, удалить products.stock_count/initial_stock
    BE-->>OP: миграция завершена (fail-fast при ошибке)
```

Идемпотентно; каталог и журнал сохраняются, остатки v1 переносятся на склад по умолчанию.
Проверка — [`migration-verify.ts`](./backend/src/database/migration-verify.ts:1) и
`pnpm migration:verify` (см. [`README.md`](./README.md)).

### 7.3 Идемпотентность (двойной клик / повтор)

- `Idempotency-Key` (UUID) генерируется фронтендом при **открытии формы** и
  передаётся в каждый `POST /operations/*` ([`idempotency.ts`](./frontend/src/lib/idempotency.ts:1)).
- Backend проверяет ключ **двумя** механизмами: предпроверка `SELECT` и
  `UNIQUE (idempotency_key)` как последний барьер при гонке. Повтор → `200`
  с той же операцией, второй записи нет.
- На фронте при `409 insufficient_stock` ключ **не сбрасывается**, показываются
  `available`/`requested`; защита от двойного клика (disabled + спиннер).

### 7.4 Конкурентная выдача последней единицы

```
Товар: stock_count = 1
Поток A: BEGIN → SELECT stock_count FOR UPDATE (1) → UPDATE 0 → INSERT → COMMIT
Поток B: BEGIN → SELECT ... FOR UPDATE (ждёт A)
         → после COMMIT A видит 0 → 0 < 1 → ROLLBACK → 409 insufficient_stock
```

`SELECT ... FOR UPDATE` (реализовано через `lock: transaction.LOCK.UPDATE`,
см. [`operations.service.ts`](./backend/src/operations/operations.service.ts:66))
держит эксклюзивную блокировку строки товара: один получает единицу, второй —
понятный отказ. Проверяется интеграционным тестом T3.

---

## 8. Сквозные механизмы

### 8.1 Аутентификация и авторизация

- **JWT**: access (15 мин) и refresh (7 дней), разные секреты
  (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`).
- Глобальные guard'ы (`APP_GUARD`): сначала `JwtAuthGuard` (проверяет токен и
  `isActive`), затем `RolesGuard` (проверяет роль по `@Roles`).
- Декларативность: `@Public` открывает маршрут, `@Roles` ограничивает,
  `@CurrentUser` инжектит пользователя из токена (не из body — защита C7).

### 8.2 Единый формат ошибок

```
{ error, message, details?, idempotencyKey?, timestamp }
```

Ошибки DTO → `422 validation_failed`; ожидаемые конфликты (UNIQUE/CHECK/FK)
перехватываются и превращаются в `409`/`404` (`sequelize-errors.ts`),
прочие — через [`AllExceptionsFilter`](./backend/src/common/filters/all-exceptions.filter.ts:1).
Фронт нормализует тело ошибки Zod-схемой
([`parseErrorResponse`](./frontend/src/api/client.ts:44)).

### 8.3 Пагинация

Общий контракт `Paged<T>` с `items` и `meta` (страница, размер, всего) —
[`common/pagination/paged.ts`](./backend/src/common/pagination/paged.ts:1).
Используется в списках товаров, категорий и журналах операций.

### 8.4 Идемпотентность операций

См. п. 7.3. Гарантия — UNIQUE-индекс на `operations.idempotency_key` плюс
предпроверка в сервисе; повтор не создаёт дубль.

---

## 9. Инфраструктура и развёртывание

### 9.1 Диаграмма развёртывания (C4-L3)

```mermaid
flowchart TB
    dev[Разработчик или DevOps]
    registry[(Docker Hub)]
    subgraph host[Хост с docker compose]
        feNode[Контейнер frontend nginx и SPA]
        beNode[Контейнер backend NestJS]
        dbNode[Контейнер db PostgreSQL 16]
        vol[(Volume pgdata)]
        feNode -->|proxy_pass /api| beNode
        beNode -->|SQL| dbNode
        dbNode --> vol
    end
    dev -->|docker compose up| host
    dev -->|docker push образов| registry
    registry -.->|pull образов| host
```

Разработчик/DevOps собирает и публикует образы в Docker Hub, затем поднимает
окружение через `docker compose up`. Внутри хоста — три контейнера, сеть
`frontend → backend → db` и volume `pgdata`.

### 9.2 Варианты compose

| Файл                                                         | Назначение                                  |
| ------------------------------------------------------------ | ------------------------------------------- |
| [`docker-compose.yml`](./docker-compose.yml:1)               | запуск готовых образов с Docker Hub         |
| [`docker-compose.yml.with-build`](./docker-compose.yml.with-build:1) | сборка образов локально (`build:`) |

- **db**: `postgres:16-alpine`, volume `pgdata`, healthcheck `pg_isready`,
  init-скрипты [`db/init/01-create-databases.sql`](./db/init/01-create-databases.sql:1)
  создают БД `warehouse` и `warehouse_test`.
- **backend**: образ `atsvetkov2020/warehouse-backend:latest`, зависит от
  здорового `db`, env `DATABASE_URL`/`JWT_*`/`PORT`.
- **frontend**: образ `atsvetkov2020/warehouse-frontend:latest`, порт `8080:80`.

### 9.3 Сеть и проксирование

Nginx отдаёт статику SPA и проксирует `/api/` на `backend:3000`
([`nginx.conf`](./frontend/nginx.conf:7)), с fallback на `index.html` для SPA-роутинга.

### 9.4 Персистентность и миграции

- Данные в volume `pgdata` переживают перезапуск.
- Миграции/сидеры применяются при старте backend идемпотентно (umzug + `SequelizeMeta`/`SequelizeData`).
- При запуске v2 над БД v1 применяется **миграция данных v1→v2** (миграции `006`–`010`).
- Swagger доступен на `/api/docs`.

### 9.5 Команды (pnpm workspace)

Корневые команды проксируют backend и frontend
([`package.json`](./package.json:6)): `build`, `dev`, `start`, `test`, `test:coverage`,
`lint`, `lint:fix`, `typecheck`, `format`, `format:check`.
Тесты — **vitest** (unit + интеграционные на реальном PostgreSQL).

---

## 10. Принятые архитектурные решения и компромиссы

| Решение                                             | Обоснование                                                          | Ссылка |
| --------------------------------------------------- | -------------------------------------------------------------------- | ------ |
| Остаток по складу в `stocks` + транзакция           | Отдельный остаток на пару `(product, warehouse)`, чёткая точка консистентности; блокировка строк `stocks` | [`specs/v2/04-database.md`](./specs/v2/04-database.md) |
| Миграция данных v1→v2 при старте (umzug)            | Обновление v1→v2 без ручного шага и без потери каталога/журнала      | [`specs/v2/04-database.md`](./specs/v2/04-database.md) |
| Идемпотентная миграция (`ON CONFLICT`/`NOT EXISTS`) | Повторный запуск не создаёт дублей                                   | [`009-migrate-v1-data-to-v2.ts`](./backend/src/migrations/009-migrate-v1-data-to-v2.ts:1) |
| `Role` как сущность (не enum)                       | Новые роли добавляются миграцией без изменения кода                  | [`specs/01-domain.md`](./specs/01-domain.md) |
| Идемпотентность через `Idempotency-Key` + UNIQUE    | Двойной клик/повтор не создаёт дубль, повтор возвращает 200          | [`operations.service.ts`](./backend/src/operations/operations.service.ts:1) |
| Детерминированный порядок блокировки двух `stocks`  | Перемещение атомарно и без дедлока при встречных transfer            | [`specs/v2/04-database.md`](./specs/v2/04-database.md) |
| `restock`/склады только admin                       | Сотрудник выдаёт/принимает/перемещает, админ ведёт каталог и склады  | [`specs/v2/01-domain.md`](./specs/v2/01-domain.md) |
| Soft-delete товара (`isActive = false`)             | Сохраняет ссылку журнала на товар (FK RESTRICT)                      | [`specs/01-domain.md`](./specs/01-domain.md) |
| Zod-валидация на границе фронта                     | Ошибки контракта ловятся рано, домен остаётся типизированным          | [`client.ts`](./frontend/src/api/client.ts:84) |
| Stateless backend                                   | Горизонтальное масштабирование, состояние только в БД                | [`app.module.ts`](./backend/src/app.module.ts:31) |

**Известные ограничения:**

- Фильтр по пользователю в глобальном журнале не реализован в UI — в API нет
  endpoint'а списка пользователей (параметр `userId` у `GET /operations` доступен).
- Механизм проверки миграции запускается отдельной командой `pnpm migration:verify`
  (не входит в `docker compose up`).

---

## 11. Схема зависимостей (сводная)

```mermaid
flowchart LR
    subgraph FE[frontend]
        types[types + schemas] --> api[api client + endpoints]
        api --> hooksQ[hooks TanStack Query]
        hooksQ --> pagesFE[pages]
        pagesFE --> comps[components]
        storeFE[Zustand auth-store] -.-> api
    end
    subgraph BE[backend]
        mainBE[main.ts] --> appMod[app.module]
        appMod --> guardsBE[guards + filter + pipe]
        appMod --> modulesBE[auth, categories, products, operations, dashboard]
        modulesBE --> entitiesBE[entities]
        modulesBE --> dataBE[migrations + seeders]
    end
    api -->|HTTP /api| mainBE
    entitiesBE -->|Sequelize| db[(PostgreSQL)]
```

---

## 12. Ссылки

- Общее описание и запуск: [`README.md`](./README.md)
- Спецификация v2 (текущая): [`specs/v2/PROJECT.md`](./specs/v2/PROJECT.md)
  ([домен](./specs/v2/01-domain.md), [API](./specs/v2/02-api.md),
  [фронтенд](./specs/v2/03-frontend.md), [БД](./specs/v2/04-database.md),
  [NFR](./specs/v2/05-nfr.md))
- Спецификация v1 (базовая): [`specs/PROJECT.md`](./specs/PROJECT.md)
  ([домен](./specs/01-domain.md), [API](./specs/02-api.md),
  [фронтенд](./specs/03-frontend.md), [БД](./specs/04-database.md),
  [NFR](./specs/05-nfr.md))
- Изменение требований v2: [`docs/change-request-v2.md`](./docs/change-request-v2.md)
- Реестр версий: [`docs/versions.md`](./docs/versions.md)
- Правила и процесс: [`AGENTS.md`](./AGENTS.md),
  [`docs/ai/CODINGSTYLE.md`](./docs/ai/CODINGSTYLE.md)
- Журнал работ: [`WORKLOG.md`](./WORKLOG.md)
- План создания документа: [`plans/architecture-description-plan.md`](./plans/architecture-description-plan.md)
