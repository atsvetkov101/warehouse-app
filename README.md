## Full-stack приложение «Склад»

> **Версия: v2.0.1** · Статус: ✅ релиз · Предшественник: v1
> Реестр версий: [`docs/versions.md`](./docs/versions.md)

### Спецификация

Текущая версия — **v2**(v2.0.1) (несколько складов): у каждого товара отдельный остаток на каждом
складе, перемещение между складами (`transfer`), миграция данных v1→v2.0.1 без потери данных.
Спецификация — [`specs/v2/`](./specs/v2/README.md): домен, контракты API, фронтенд, схема БД
и нефункциональные требования. Изменение требований —
[`docs/change-request-v2.md`](./docs/change-request-v2.md).

Базовая версия — **v1** (один склад): спецификация в [`specs/`](./specs/README.md) (домен,
API, фронтенд, схема БД, NFR) и решения «сложного места» (конкурентная выдача,
идемпотентность, сходимость остатка с журналом).

> Реализация v2: бэкенд — [`TASK6-backend-v2.md`](./tasks/TASK6-backend-v2.md),
> фронтенд — [`TASK7-frontend-v2.md`](./tasks/TASK7-frontend-v2.md),
> проверка миграции — [`TASK8-migration-verify-v2.md`](./tasks/TASK8-migration-verify-v2.md),
> документация и инфраструктура — [`TASK9-docs-docker-v2.md`](./tasks/TASK9-docs-docker-v2.md).

### Поддержка нескольких складов (v2, backend)

- **Склады:** `GET/POST/PUT/DELETE /api/warehouses` (запись — только `admin`),
  `GET /api/warehouses/:id/stocks` — остатки товаров на складе. Деактивация склада с
  ненулевым остатком запрещена (`409 warehouse_not_empty`).
- **Остаток по складу:** таблица `stocks` `(product_id, warehouse_id, quantity,
  initial_quantity)`, `UNIQUE (product_id, warehouse_id)`, `CHECK (quantity >= 0)`;
  остаток меняется только операциями.
- **Операции:** `issue` / `return` / `restock` / **`transfer`** — с обязательным
  `warehouseId` (для `transfer` — ещё `targetWarehouseId`); обязательный заголовок
  `Idempotency-Key`. Перемещение сохраняет суммарное количество (BR-4).
- **Создание товара:** `POST /api/products` принимает `warehouseId` и `initialStock` —
  начальный остаток задаётся на выбранном складе (BR-9).
- **Дашборд:** `GET /api/dashboard/*` — с разрезом по складу (`warehouseId`), включая
  сводку («Сумма остатков», «Нет в наличии»).
- **Миграция v1→v2:** применяется автоматически при старте backend (миграции `006`–`010`,
  идемпотентно): остатки v1 переносятся на склад `MAIN`, каталог и журнал сохраняются.
  Спецификация и проверки — [`specs/v2/`](./specs/v2/README.md).
- **Демо-данные и обновление:** демо-данные (пользователи, категории, товары, склады
  `RES`/`SHOP`, остатки, операции) загружаются **только на чистой БД**. При запуске над
  существующей БД (обновление v1→v2) они не заливаются — данные пользователя не
  повреждаются; обязательные данные (склад по умолчанию `MAIN`, роли `admin`/`employee`)
  обеспечиваются идемпотентно.

### Поддержка нескольких складов (v2, frontend)

- **Глобальный выбор склада** — селектор в шапке («Все склады» или конкретный склад),
 сохраняется в Zustand-сторе (`warehouse-active`); влияет на каталог, карточку товара,
 журнал операций и дашборд.
- **Каталог** — остаток показывается на выбранном складе или суммарно (`warehouseId` в `GET /products`).
- **Карточка товара** — остатки по каждому складу, суммарный остаток, кнопка «Переместить».
- **Страница «Склады»** (`/warehouses`, admin) — список с `totalStockUnits`/`productCount`,
 CRUD через модалки, предупреждение `warehouse_not_empty` при деактивации.
- **Форма перемещения** (`transfer`) — селектор источника (по умолчанию активный склад),
 селектор получателя (исключая источник), кнопка недоступна без получателя.
- **Форма товара** (admin) — выбор склада и `initialStock` при создании.
- Идемпотентность и защита от двойного клика сохранены (ключ на открытие формы, показ
 `details.available`/`details.requested` при `insufficient_stock`).

### Функциональность

- **Склады:** несколько складов (CRUD — admin), у каждого товара отдельный остаток на каждом складе.
- Товары, категории, остатки; поиск по названию, категории, наличию (с учётом склада).
- **Операции на складе:** выдача (`issue`), возврат (`return`), дозагрузка (`restock`),
  **перемещение** (`transfer`) между складами — кому, сколько, когда.
- Роли: администратор ведёт каталог, склады и дозагрузку; сотрудник выдаёт, принимает
  и перемещает товар.
- Журнал операций по каждому товару и глобальный (со складом и складом-получателем).
- Дашборд с разрезом по складу.

**Сложное место:**

- Двое одновременно выдают последнюю единицу **со склада**: один получает её, второй — понятный отказ.
- Двойной клик или повтор запроса не создаёт вторую выдачу.
- Остаток **по складу** всегда сходится с журналом.
- Перемещение между складами сохраняет общее количество и атомарно (при нехватке — откат).
- Миграция v1→v2 переносит остатки v1 без потери каталога и журнала.

**Демо-данные:** администратор и 2 сотрудника, 3 склада (MAIN/RES/SHOP), 50+ товаров
в 5–6 категориях, распределённые остатки, 20+ операций (включая `transfer`).

### Как проверить «сложное место»

- **Конкурентная выдача / перемещение:** интеграционные тесты `operations-concurrency`
  (T3) и `transfer` (T5/T6) — `pnpm test:integration`.
- **Идемпотентность:** тест `operations-idempotency` (T4) — повтор с тем же
  `Idempotency-Key` не создаёт вторую операцию.
- **Сходимость остатка с журналом:** тест `stock-consistency` (T1/T2).
- **Миграция v1→v2:** `pnpm migration:verify` (см. раздел «Проверка миграции v1→v2»).
- Вручную: `docker compose up`, войти, выполнить операции и сверить остаток по складам.

### Требования

- `docker compose up` запускает всё в чистом окружении без настройки.
- Данные переживают перезапуск.
- Есть вход по паролю, демо-данные уже загружены.
- Есть живая страница с документацией API (Swagger или аналог).
- Сложное место покрыто автотестами.
- GitHub Actions запускает линтер и тесты.

### Запуск приложения

```bash
# 1. Зависимости
pnpm install

# 2. Поднять всё (БД + backend + frontend)
docker compose up --build
# frontend: http://localhost:8080
# backend:  http://localhost:3000/api
# Swagger:  http://localhost:3000/api/docs
# БД:       postgres://postgres:postgres@localhost:5432/warehouse
```

образ atsvetkov2020/warehouse-frontend 
тег v2.0.1
Digest ed532d1663d1

образ atsvetkov2020/warehouse-backend
тег v2.0.1
Digest cdea91d56b96

### Демо-вход (после seed)

> Демо-данные загружаются только при первом старте на чистой БД. При обновлении
> существующей БД (v1→v2.0.1) демо-данные не заливаются; обеспечиваются только склад
> по умолчанию `MAIN` и роли.

- admin / admin123 (роль `admin`)
- employee1 / emp123, employee2 / emp123 (роль `employee`)

### Команды (корневые, workspace)

| Команда                 | Что делает                                     |
| ----------------------- | ---------------------------------------------- |
| `pnpm install`          | установка зависимостей (workspace)             |
| `pnpm build`            | сборка backend + frontend                      |
| `pnpm dev`              | параллельный dev backend + frontend            |
| `pnpm start`            | запуск собранного backend                      |
| `pnpm test`             | все тесты: backend unit+integration + frontend |
| `pnpm test:unit`        | unit-тесты без БД (backend + frontend)         |
| `pnpm test:integration` | интеграционные тесты backend (нужна БД)        |
| `pnpm migration:verify` | проверка миграции v1→v2 (нужна БД)             |
| `pnpm test:watch`       | режим наблюдения (backend)                     |
| `pnpm test:coverage`    | покрытие v8                                    |
| `pnpm lint`             | ESLint (backend + frontend)                    |
| `pnpm lint:fix`         | ESLint с автоисправлением                      |
| `pnpm typecheck`        | tsc --noEmit (backend + frontend)              |
| `pnpm format`           | Prettier write                                 |
| `pnpm format:check`     | Prettier проверка                              |
| `pnpm lint:staged`      | ESLint --fix по staged-файлам (git pre-commit) |

> `pnpm format` и `pnpm format:check` не форматируют Markdown: файлы `*.md` исключены
> через [`.prettierignore`](./.prettierignore) (документация, планы, задачи и логи
> сохраняют авторскую разметку). Prettier применяется к `.ts`, `.tsx`, `.js`, `.json`,
> `.yml`, `.yaml`.

### Тесты

- `pnpm test:unit` — быстрые unit-тесты (`backend/src/**/*.spec.ts`), **БД не нужна**.
- `pnpm test:integration` — интеграционные тесты backend (`backend/test/**/*.test.ts`),
  **требуют запущенный PostgreSQL**: `docker compose up -d db` (тестовая БД
  `warehouse_test` создаётся init-скриптом `db/init`).
- `pnpm test` — всё вместе: unit + integration backend и тесты frontend.
- Один unit-файл без БД:
  `pnpm --filter @warehouse/backend exec vitest run --project unit backend/src/.../*.spec.ts`.

### Проверка миграции v1→v2

Механизм проверяет, что развёрнутая система v1 корректно обновляется до v2 **без потери
данных**. Запускается одной командой (требуется PostgreSQL, как для интеграционных тестов):

```bash
pnpm migration:verify
```

Что происходит:

1. в отдельной временной БД (`warehouse_migration_test`) применяется схема v1
   (миграции `001`–`005`) и заливаются демо-данные v1;
2. снимается **снапшот агрегатов v1** (количество `products`/`categories`/`operations`,
   множество `operations.idempotency_key`, `products.stock_count`, `products.initial_stock`);
3. запускаются миграции v2.0.1 (`006`–`010`) — миграция данных выполняется автоматически,
   как при старте backend;
4. агрегаты v1 и v2.0.1 сверяются по инвариантам:
   - количество `products`, `categories`, `operations` до = после;
   - множество `operations.idempotency_key` до = после (журнал целостен);
   - `Σ stocks.quantity` по каждому товару (v2.0.1) = `products.stock_count` (v1);
   - `stocks.initial_quantity` склада `MAIN` = `products.initial_stock` (v1);
   - все `operations.warehouse_id IS NOT NULL` и указывают на склад по умолчанию.

Любое расхождение приводит к падению теста (ненулевой код завершения) — пригодно для CI.
Негативные кейсы (искусственная порча `stocks.quantity`/`stocks.initial_quantity`)
проверяют, что расхождение действительно обнаруживается.

Логика сверки вынесена в `backend/src/database/migration-verify.ts`
(`captureV1Snapshot`, `captureV2State`, `verifyMigration`, `serializeSnapshot`/`parseSnapshot`),
тест — `backend/test/migration-verify.test.ts` (T7), unit-тесты — `migration-verify.spec.ts`.

> **Ручной сценарий через docker compose** (для проверки на «боевых» данных): поднять v1,
> загрузить данные, снять `pg_dump`; в той же папке поднять v2 (`docker compose up --build`) —
> миграции `006`–`010` применятся при старте; сверить агрегаты запросами из списка выше.

### Скрипты выгрузки структуры и данных БД

Две утилиты выгружают БД `warehouse` в Markdown — для сравнения структуры и данных
между версиями/окружениями. Имя выходного файла передаётся аргументом; сортировка
таблиц, колонок, ограничений, индексов и строк данных — детерминированная.

```bash
# структура таблиц
pnpm db:structure -- temp/db-structure.md
# данные таблиц
pnpm db:data -- temp/db-data.md
```

- Подключение — по `DATABASE_URL` (по умолчанию
  `postgres://postgres:postgres@localhost:5432/warehouse`).
- Дампятся **все** таблицы схемы `public` (включая служебные
  `SequelizeMeta`/`SequelizeData`).
- Строки сортируются по первичному ключу (при его отсутствии — по всем колонкам),
  `NULL` — наименьшее значение; значения экранируются (перевод строки → `<br>`,
  `|` → `\|`).
- Путь к выходному файлу — относительно `backend/` (там выполняется `ts-node`);
  временные дампы кладём в `temp/`.
- Реализация: [`backend/src/database/db-dump.ts`](./backend/src/database/db-dump.ts:1)
  и CLI `get-structure.ts`/`get-data.ts`; unit-тесты — `db-dump.spec.ts`.

### CI (GitHub Actions)

Workflow [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) запускается на pull request
и на push в `main`/`master` и прогоняет:

1. `pnpm install --frozen-lockfile`
2. `pnpm format:check` (Prettier)
3. `pnpm lint` (ESLint)
4. `pnpm typecheck` (tsc)
5. `pnpm build`
6. `pnpm test` (unit + интеграционные backend и тесты frontend)

Интеграционные тесты backend требуют PostgreSQL: в CI поднимается service-контейнер
`postgres:16-alpine` с тестовой БД `warehouse_test` (переменные `DATABASE_URL_TEST`,
`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` заданы на уровне job).

### Git-хуки (pre-commit)

Репозиторий использует [Husky](https://typicode.github.io/husky/) +
[lint-staged](https://github.com/lint-staged/lint-staged). Хук `pre-commit` автоматически
прогоняет **ESLint с автоисправлением** (`eslint --fix`) по изменённым (staged) файлам
backend и frontend и **повторно индексирует** исправления — они попадают в тот же коммит.

- Хук ставится автоматически при `pnpm install` (скрипт `prepare: husky`).
- Ручной прогон по staged-файлам: `pnpm lint:staged`.
- Конфигурация — [`lint-staged.config.js`](./lint-staged.config.js); ESLint запускается в
  каталоге соответствующего пакета (`pnpm --filter … exec`), поэтому подхватывается его
  собственный `eslint.config.js`.
- Ошибки, которые ESLint не может автоисправить, блокируют коммит; обойти хук можно через
  `git commit --no-verify` (не рекомендуется).

### Структура проекта

```
warehouse-app/
├── backend/                  # NestJS 12 + Sequelize + PostgreSQL
│   ├── src/
│   │   ├── entities/         # Sequelize-модели (role, user, category, product, warehouse, stock, operation)
│   │   ├── migrations/       # миграции 001–010 (v1: 001–005; v2: 006–010, включая миграцию данных)
│   │   ├── seeders/          # сидеры (роли, пользователи, категории, товары, склады, остатки, операции)
│   │   ├── database/         # старт-раннер миграций/сидеров + механизм проверки миграции
│   │   ├── auth/             # login/refresh/me
│   │   ├── categories/       # CRUD категорий
│   │   ├── products/         # каталог: список/карточка/CRUD, остатки по складам
│   │   ├── warehouses/       # CRUD складов, остатки склада
│   │   ├── operations/       # issue/return/restock/transfer, транзакция, идемпотентность
│   │   ├── dashboard/        # summary / top-issued / activity (разрез по складу)
│   │   └── main.ts           # /api prefix, Swagger /api/docs
│   └── package.json
├── frontend/                 # React 18 + Vite + TanStack Query + Zustand + React Router
│   ├── src/
│   │   ├── types/api.ts      # типизированный API-контракт (зеркало specs/v2/02-api.md)
│   │   ├── api/              # fetch-клиент (Bearer, ошибки) + endpoint-функции
│   │   ├── stores/           # Zustand auth-store + warehouse-store (активный склад)
│   │   ├── lib/idempotency.ts# генерация idempotency key на форму
│   │   └── pages/            # /login, / (каталог), /products/:id, /operations, /dashboard, /warehouses
│   └── package.json
├── specs/                    # спецификация v1 (specs/v2/ — спецификация v2)
├── docker-compose.yml        # db (postgres:16-alpine) + backend + frontend
├── .env.example              # DATABASE_URL, JWT secrets, PORT
├── pnpm-workspace.yaml       # workspace: backend + frontend
└── .github/workflows/ci.yml  # CI: линтер + тесты (GitHub Actions)
```
