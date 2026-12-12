## Full-stack приложение «Склад»

### Спецификация

Аналитическая проработка (этап 1) описана в [`specs/`](./specs/README.md):
домен, контракты API, фронтенд, схема БД и нефункциональные требования,
а также решения «сложного места» (конкурентная выдача, идемпотентность,
сходимость остатка с журналом).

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

### Структура проекта (скелет, TASK2)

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
└── pnpm-workspace.yaml       # workspace: backend + frontend
```

### Запуск скелета

```bash
# 1. Зависимости
pnpm install

# 2. Поднять всё (БД + backend + frontend)
docker compose up --build
# frontend: http://localhost:8080
# backend:  http://localhost:3000/api
# Swagger:  http://localhost:3000/api/docs
# БД:       postgres://postgres:postgres@localhost:5432/warehouse

# 3. Миграции и сидеры выполняются автоматически при старте backend
#    (после подключения к БД, идемпотентно).
#    Вручную (опционально):
pnpm --filter @warehouse/backend migrate:up
pnpm --filter @warehouse/backend seed
```

### Команды (корневые, workspace)

| Команда              | Что делает                          |
| -------------------- | ----------------------------------- |
| `pnpm install`       | установка зависимостей (workspace)  |
| `pnpm build`         | сборка backend + frontend           |
| `pnpm dev`           | параллельный dev backend + frontend |
| `pnpm start`         | запуск собранного backend           |
| `pnpm test`          | unit-тесты (backend + frontend)     |
| `pnpm test:watch`    | режим наблюдения (backend)          |
| `pnpm test:coverage` | покрытие v8                         |
| `pnpm lint`          | ESLint (backend + frontend)         |
| `pnpm lint:fix`      | ESLint с автоисправлением           |
| `pnpm typecheck`     | tsc --noEmit (backend + frontend)   |
| `pnpm format`        | Prettier write                      |
| `pnpm format:check`  | Prettier проверка                   |

### Демо-вход (после seed)

- admin / admin123 (роль `admin`)
- employee1 / emp123, employee2 / emp123 (роль `employee`)

### Статус TASK2

Скелет готов: структура создана, все команды package.json выполняются,
API-контракт между бэком и фронтом зафиксирован в `frontend/src/types/api.ts`
и Swagger'е.

### Статус TASK3 (бэкенд)

Бэкенд реализован полностью по `specs/`:

- **Auth**: реальный JWT (access 15 мин / refresh 7 дней), `login` / `refresh` / `me`,
  глобальные `JwtAuthGuard` (проверка активности пользователя) и `RolesGuard`
  (`@Public`, `@Roles`, `@CurrentUser`).
- **Единый формат ошибок** `{ error, message, details?, idempotencyKey?, timestamp }`,
  `422 validation_failed` на ошибки DTO.
- **Categories**: CRUD, `productCount`, поиск/сортировка, `204` на удаление,
  `409 category_taken` / `category_in_use`.
- **Products**: список (поиск по названию, фильтры `sku`/`categoryId`/`inStock`,
  default `isActive=true`, `initialStock` скрыт), карточка с `totals`,
  `POST/PUT/DELETE` (soft-delete), `409 sku_taken`, `404 not_found`.
- **Operations**: `issue` / `return` / `restock` в одной транзакции (`SELECT … FOR UPDATE`),
  обязательный `Idempotency-Key` (UUID) — повтор возвращает `200` без дубля,
  `restock` только admin, `recipientName` обязателен для `issue`,
  `409 insufficient_stock` / `product_inactive`.
- **Журналы**: `GET /api/products/:productId/operations` (по товару),
  `GET /api/operations` (глобальный, фильтры `type`/`productId`/`userId`/`from`/`to`).
- **Dashboard**: `summary` (в т.ч. `operationsByType`), `top-issued`, `activity`.
- **Старт-раннер** миграций и сидеров (`umzug`, таблицы `SequelizeMeta`/`SequelizeData`,
  совместимо с `sequelize-cli`); выполняется при старте после подключения к БД.
- **Демо-данные**: 3 пользователя, 6 категорий, 54 товара, 23 операции
  (согласованы по BR-2).
- **Тесты**: unit + интеграционные на реальном PostgreSQL — T1 (сходимость остатка),
  T3 (конкурентная выдача), T4 (идемпотентность), CRUD/поиск/роли/soft-delete.

CI (GitHub Actions) — отдельная задача.
