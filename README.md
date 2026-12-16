## Full-stack приложение «Склад»

> **Версия: v1** · Статус: ✅ релиз · Преемник: v2 (в разработке)
> Реестр версий: [`docs/versions.md`](./docs/versions.md)

### Спецификация

Аналитическая проработка (этап 1) описана в [`specs/`](./specs/README.md) — спецификация
**v1** (один склад): домен, контракты API, фронтенд, схема БД и нефункциональные требования,
а также решения «сложного места» (конкурентная выдача, идемпотентность,
сходимость остатка с журналом).

> **Следующая версия — v2** (несколько складов): изменение требований —
> [`docs/change-request-v2.md`](./docs/change-request-v2.md), спецификация —
> [`specs/v2/`](./specs/v2/README.md). Бэкенд v2 реализован
> ([`TASK6-backend-v2.md`](./tasks/TASK6-backend-v2.md)), фронтенд v2 — экраны работы
> с несколькими складами ([`TASK7-frontend-v2.md`](./tasks/TASK7-frontend-v2.md)).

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
- **Дашборд:** `GET /api/dashboard/*` — с разрезом по складу (`warehouseId`).
- **Миграция v1→v2:** применяется автоматически при старте backend (миграции `006`–`010`,
  идемпотентно): остатки v1 переносятся на склад `MAIN`, каталог и журнал сохраняются.
  Спецификация и проверки — [`specs/v2/`](./specs/v2/README.md).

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

- Товары, категории, остатки
- Выдача и возврат: кому, сколько, когда
- Роли: администратор ведёт каталог, сотрудник выдаёт и принимает
- Поиск по названию, категории, наличию
- Журнал операций по каждому товару

**Сложное место:**

- Двое одновременно выдают последнюю единицу: один получает её, второй — понятный отказ.
- Двойной клик или повтор запроса не создаёт вторую выдачу.
- Остаток всегда сходится с журналом.

**Демо-данные:** администратор и 2 сотрудника, 50+ товаров, 20+ операций.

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

### Демо-вход (после seed)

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
3. запускаются миграции v2 (`006`–`010`) — миграция данных выполняется автоматически,
   как при старте backend;
4. агрегаты v1 и v2 сверяются по инвариантам:
   - количество `products`, `categories`, `operations` до = после;
   - множество `operations.idempotency_key` до = после (журнал целостен);
   - `Σ stocks.quantity` по каждому товару (v2) = `products.stock_count` (v1);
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
│   │   ├── entities/         # Sequelize-модели (role, user, category, product, operation)
│   │   ├── migrations/       # sequelize-cli миграции (001–005, обратимые)
│   │   ├── seeders/          # сидеры (роли)
│   │   ├── auth/             # login/refresh/me (каркас)
│   │   ├── categories/       # CRUD категорий
│   │   ├── products/         # каталог: список/карточка/CRUD
│   │   ├── operations/       # issue/return/restock, транзакция, идемпотентность
│   │   ├── dashboard/        # summary / top-issued / activity
│   │   └── main.ts           # /api prefix, Swagger /api/docs
│   └── package.json
├── frontend/                 # React 18 + Vite + TanStack Query + Zustand + React Router
│   ├── src/
│   │   ├── types/api.ts      # типизированный API-контракт (зеркало specs/02-api.md)
│   │   ├── api/              # fetch-клиент (Bearer, ошибки) + endpoint-функции
│   │   ├── stores/           # Zustand auth-store
│   │   ├── lib/idempotency.ts# генерация idempotency key на форму
│   │   └── pages/            # /login, / (каталог)
│   └── package.json
├── docker-compose.yml        # db (postgres:16-alpine) + backend + frontend
├── .env.example              # DATABASE_URL, JWT secrets, PORT
├── pnpm-workspace.yaml       # workspace: backend + frontend
└── .github/workflows/ci.yml  # CI: линтер + тесты (GitHub Actions)
```
