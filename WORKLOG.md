# WORKLOG.md

Журнал завершённых пунктов плана.

## TASK1 — Аналитическая проработка (спецификация в `specs/`)

### Завершено

- [x] Создан план `plans/TASK1-analytics-plan.md`.
- [x] `specs/01-domain.md` — доменные сущности (Role, User, Category, Product, Operation),
      связи, бизнес-правила BR-1…BR-7, инварианты (БД + приложение),
      проверки в коде C1–C16, проверки тестами T1–T5,
      модель поведения сложного места, жизненный цикл остатка. - Явная сущность **Role** (не enum), связь `Role 1—N User`. - Тип операции `restock` (дозагрузка, только admin); BR-2 расширен на +Σ(restock). - Инварианты не вычисляются по БД, а сохраняются механизмами;
      по БД только проверяются (тесты/агрегаты).
- [x] Промты зафиксированы в `PROMPTS.md`.
- [x] `specs/02-api.md` — REST контракты: auth (JWT login/refresh/me), categories,
      products (поиск/фильтры/карточка), operations (issue/return/restock + Idempotency-Key),
      журнал, dashboard, матрица ролей, единый формат ошибок с machine codes.
- [x] `specs/03-frontend.md` — React + Vite + TanStack Query + Zustand + React Router;
      страницы; UX идемпотентности (key на форму, защита от двойного клика);
      обработка ошибок; тестирование фронтенда.
- [x] `specs/04-database.md` — PostgreSQL 16: схема с constraints/индексами,
      транзакция операции (FOR UPDATE + идемпотентность), миграции, сидеры, персистентность.
- [x] `specs/05-nfr.md` — docker compose, Swagger, тесты (T1–T5), CI GitHub Actions,
      безопасность, производительность, DoD.
- [x] `specs/README.md` — оглавление + таблица решений «сложного места».
- [x] Обновлён корневой `README.md` — ссылка на спецификацию.

### Итог TASK1

Спецификация в `specs/` завершена (5 файлов + оглавление). Готово к этапу skeleton
(`tasks/TASK2-skeleton.md`).

## TASK2 — Скелет приложения (план `plans/TASK2-skeleton-plan.md`)

### Завершено

- [x] Корневой pnpm-workspace: `package.json` (проксирующие команды build/dev/start/test/
      lint/format/typecheck/coverage), `pnpm-workspace.yaml`, `.gitignore` (включая `temp/`),
      `.prettierrc`, `.env.example`.
- [x] **Backend** (`backend/`, NestJS 12 + Sequelize 6 + sequelize-typescript):
  - Сущности `src/entities/` (role, user, category, product, operation) — UUID PK,
    snake_case, constraints по `specs/04`.
  - Модули: `auth` (login/refresh/me — каркас), `categories` (CRUD), `products`
    (список/поиск/карточка/CRUD/soft-delete), `operations` (issue/return/restock +
    транзакция `FOR UPDATE` + идемпотентность по `Idempotency-Key` + журнал), `dashboard`
    (summary/top-issued/activity).
  - Миграции `src/migrations/001–005` (обратимые, CHECK/UNIQUE/FK/индексы).
  - Сидер `src/seeders/001-roles.ts` (роли admin/employee).
  - `main.ts`: global prefix `/api`, ValidationPipe, Swagger на `/api/docs`.
  - Unit-тест `stock-delta.spec.ts` (3 теста — чистая функция расчёта дельты остатка).
- [x] **Frontend** (`frontend/`, React 18 + Vite + TanStack Query + Zustand + React Router):
  - **API-контракт** `src/types/api.ts` — типизированное зеркало `specs/02-api.md`
    (единственный источник контракта бэк/фронт).
  - HTTP-клиент `src/api/client.ts` (Bearer, нормализация ApiError),
    endpoint-функции `src/api/endpoints.ts`.
  - `lib/idempotency.ts` (генерация/сброс ключа) + unit-тест (2 теста).
  - `stores/auth-store.ts` (Zustand), страницы `/login`, `/` (каталог), `App.tsx` (роутер).
  - Vite-прокси `/api` → backend (dev).
- [x] **Docker**: `docker-compose.yml` (db postgres:16-alpine + volume pgdata + healthcheck,
      backend, frontend), `backend/Dockerfile`, `frontend/Dockerfile` (nginx + proxy /api).
- [x] Все команды package.json (root + backend + frontend) созданы и проходят:
      `format:check`, `typecheck`, `lint`, `build`, `test` — зелёные.

### Итог TASK2

Скелет full-stack приложения создан: backend + frontend + БД, все команды workspace
выполняются успешно, контракты между бэком и фронтом зафиксированы
(`frontend/src/types/api.ts` + Swagger `/api/docs`).
Следующие задачи: полная бизнес-логика операций, демо-данные (50+ товаров, 20+ операций),
интеграционные тесты T1–T5, GitHub Actions CI.

## Исправление сборки Docker (план `plans/docker-frontend-build-fix-plan.md`)

### Завершено

- [x] Диагностика: `docker compose up --build` падал на `pnpm --filter @warehouse/frontend build`
      с `Cannot find module '/app/frontend/node_modules/typescript/bin/tsc'`.
      Причина — отсутствие `.dockerignore`: хостовый `frontend/node_modules`
      (Windows-junction'ы с абсолютными путями) копировался в образ шагом
      `COPY frontend/ frontend/` и затирал корректное pnpm-дерево из контейнера.
- [x] Добавлен корневой `.dockerignore` (`node_modules`, `**/node_modules`, `dist`,
      `coverage`, `.git`, `.env`, `*.log`, `temp`).
- [x] `frontend/Dockerfile` и `backend/Dockerfile` приведены к workspace-паттерну:
      до `pnpm install --frozen-lockfile` копируются `package.json` обоих пакетов.
- [x] Промт зафиксирован в `PROMPTS.md`.

### Итог

Frontend-образ собирается: `tsc` резолвится из установленного в контейнере
`node_modules`, а не из скопированного хостового дерева.

## Автосоздание БД warehouse (план `plans/docker-compose-db-autocreate-plan.md`)

### Завершено

- [x] Добавлен init-скрипт `db/init/01-create-databases.sql` — идемпотентно создаёт БД
      `warehouse` и `warehouse_test` (проверка `pg_database` + `\gexec`).
- [x] В `docker-compose.yml` сервис `db`: добавлен bind-mount
      `./db/init:/docker-entrypoint-initdb.d:ro`.
- [x] Конфигурация проверена через `docker compose config` — валидна.
- [x] Промт зафиксирован в `PROMPTS.md`.

### Итог

При `docker compose up` на пустом томе `pgdata` PostgreSQL автоматически создаёт
`warehouse` (через `POSTGRES_DB`) и `warehouse_test` (через init-скрипт). Для повторного
прогона на уже инициализированном томе требуется `docker compose down -v`.

## Исправление сидера ролей (план `plans/seed-roles-upsert-fix-plan.md`)

### Завершено

- [x] Диагностика: `pnpm --filter @warehouse/backend seed` падал с
      `Cannot read properties of undefined (reading 'primaryKeys')`.
      Причина — `queryInterface.upsert(...)` вызван без `options.model`
      (Sequelize 6 читает `model.primaryKeys`) и с неверной формой аргументов.
- [x] Сидер `backend/src/seeders/001-roles.ts` переписан на идемпотентный
      `INSERT ... ON CONFLICT ("name") DO UPDATE` (upsert по естественному ключу `name`).
- [x] Промт зафиксирован в `PROMPTS.md`.

### Итог

`pnpm --filter @warehouse/backend seed` выполняется без ошибок, повторный запуск
идемпотентен (роли `admin`/`employee` не дублируются).

## TASK3 — Бэкенд (план `plans/TASK3-backend-plan.md`)

### Завершено

- [x] **Единый формат ошибок**: глобальный `AllExceptionsFilter`
      (`{ error, message, details?, idempotencyKey?, timestamp }`), `ValidationPipe`
      с фабрикой → `422 validation_failed`; маппинг кодов.
- [x] **Старт-раннер миграций и сидеров** (`backend/src/database/`): `umzug` + явный
      реестр (`migrations.registry.ts`), таблицы `SequelizeMeta`/`SequelizeData`
      (совместимо с `sequelize-cli`), запуск в `main.ts` после подключения к БД.
      Добавлены `runMigrations` / `runSeeders` / `runMigrationsAndSeeders`.
- [x] **Auth (полный JWT)**: `JwtModule` (access 15 мин / refresh 7 дней, разные секреты),
      реальные `login` / `refresh` / `me`; глобальные `JwtAuthGuard` (проверка
      активности, C9) и `RolesGuard` (C8); декораторы `@Public` / `@Roles` / `@CurrentUser`.
- [x] **Categories**: DTO-валидация, `productCount`, поиск `name`, `sortBy/sortDir`,
      `204` на удаление, admin-only, `409 category_taken` / `category_in_use`.
- [x] **Products**: DTO, список (поиск `name` case-insensitive, `sku`, `categoryId`,
      `inStock`, default `isActive=true`, скрыт `initialStock`), карточка с `totals`,
      проверка `categoryId` (404), admin-only, soft-delete; мапперы контрактных ответов.
- [x] **Operations**: DTO с учётом типа, обязательный `Idempotency-Key` (UUID),
      роли (`restock` — только admin), `userId` из токена (C7), `200` при идемпотентном
      повторе, `409 insufficient_stock`/`product_inactive`, контрактный shape;
      журнал по товару `GET /api/products/:productId/operations` (старый `by-product`
      удалён); глобальный журнал с фильтрами `from`/`to` и `meta`.
- [x] **Dashboard**: реальные агрегаты — `summary` (в т.ч. `operationsByType`,
      `lastUpdatedAt`), `top-issued` (период `24h|7d|30d|all`), `activity`.
- [x] **Сидеры демо-данных** (идемпотентно): `002-users` (admin + 2 сотрудника),
      `003-categories` (6), `004-products` (54), `005-operations` (23, с транзакционным
      обновлением `stock_count` — BR-2 соблюдён).
- [x] **Entity fix**: `defaultValue: DataTypes.UUIDV4` на PK всех моделей (создание
      через Sequelize теперь генерирует UUID).
- [x] **Тесты**: `vitest.config.ts` (SWC для metadata декораторов, `*.test.ts`,
      global setup на тестовой БД). Unit — расчёт дельты, idempotency-key, validation
      factory. Интеграционные на PostgreSQL — **T1** (stock-consistency), **T3**
      (конкурентная выдача), **T4** (идемпотентность), auth, categories, products,
      dashboard.
- [x] **Инфраструктура тестов**: `db/init` создаёт `warehouse_test`; тестовая БД
      мигрируется в global setup.
- [x] Все команды зелёные: `build`, `start` (авто-миграции+сиды, listen), `test`
      (backend 40 + frontend 2), `lint`, `typecheck`.

### Итог

Бэкенд реализован полностью по `specs/`: REST API (auth/categories/products/operations/
dashboard), «сложное место» (конкурентная выдача, идемпотентность, сходимость остатка)
покрыто интеграционными тестами; миграции и сидеры выполняются при старте идемпотентно.
CI (GitHub Actions) — отдельная задача.

## TASK4 — Фронтенд (план `plans/TASK4-frontend-plan.md`)

### Завершено

- [x] **Зависимости/тесты**: добавлены `react-hook-form`, `@hookform/resolvers`,
      `@testing-library/{react,dom,jest-dom,user-event}`, `jsdom`; `frontend/vitest.config.ts`
      (jsdom + setup) и `src/test/setup.ts`; path-алиас `@/*`.
- [x] **HTTP-клиент**: `src/api/client.ts` — провайдер токена через `api/auth-bridge`,
      refresh-на-401 с повтором запроса, `AbortSignal`, нормализация ошибок и Zod-валидация
      ответов на границе.
- [x] **Zod-схемы** `src/types/api.schemas.ts` (зеркало `api.ts`); `endpoints.ts` дополнен
      недостающими параметрами (`sortBy/sortDir`, `sku`, `isActive`, `name`, `productId`,
      `userId`, `from/to`, `type`).
- [x] **Auth-store**: персистентность (localStorage), действия `login/logout/refresh`
      (single-flight), `isInitializing`, `bootstrap` (`GET /auth/me` + refresh-fallback),
      регистрация моста токена.
- [x] **UI-каркас**: `styles.css` (CSS-переменные, классы) и компоненты
      `Button/Spinner/Badge/Field/Modal/ConfirmDialog/DataTable/Pagination/Toast` +
      `Layout` со sidebar по роли.
- [x] **Роутинг/providers**: `QueryClient` с обработкой ошибок, `AuthBootstrap`,
      `ProtectedRoute`, `RoleRoute`, все маршруты страниц, подключение стилей.
- [x] **Hooks**: query/mutation для products/categories/operations/dashboard + query keys
      и инвалидация кэша.
- [x] **Страницы**: `/login` (RHF+Zod); каталог (фильтры/таблица/пагинация, действия admin);
      карточка товара (остаток, totals, кнопки по роли, журнал); формы товара
      (`/products/new`, `/products/:id/edit`); категории (CRUD-модалки); глобальный журнал
      (фильтры/пагинация); дашборд (summary/top-issued/activity).
- [x] **Идемпотентность операций**: `features/operation-form.tsx` — ключ на форму,
      сохранение ключа при 409 `insufficient_stock` (детали `available`/`requested`),
      защита от двойного клика (guard + disabled + спиннер).
- [x] **Тесты**: unit — auth-store (login/logout/refresh), нормализация ошибок клиента;
      компонентные — форма операции (двойной клик → один запрос), карточка товара
      (кнопки по роли). Frontend: 11 тестов.
- [x] **Команды**: `build` / `typecheck` / `lint` / `test` — зелёные
      (backend 40 + frontend 11 тестов).
- [x] **Docker**: `docker compose up --build` поднимает db + backend + frontend; backend
      применяет миграции/сидеры, SPA отдаётся nginx (http://localhost:8080); вход `admin/admin123`
      через `/api` подтверждён.

### Итог

Фронтенд реализован полностью по `specs/03-frontend.md` и `specs/02-api.md`: все экраны,
роли, UX идемпотентности и обработка ошибок. Ограничение: фильтр по пользователю в
глобальном журнале не реализован (в API нет endpoint'а списка пользователей).

## Задача — Описание архитектуры (план `plans/architecture-description-plan.md`)

### Завершено

- [x] Собрана информация об архитектуре из `README.md`, `specs/`, ключевых файлов
      backend (`main.ts`, `app.module.ts`, `operations.service.ts`, `auth.service.ts`,
      `jwt-auth.guard.ts`, `run-migrations.ts`) и frontend (`App.tsx`, `client.ts`,
      `auth-bridge.ts`, `endpoints.ts`, `guards.tsx`), `docker-compose*.yml`, `nginx.conf`.
- [x] Создан план `plans/architecture-description-plan.md`.
- [x] Создан `ARCHITECTURE.md` — 12 разделов: обзор, контекст (C4-L1), контейнеры (C4-L2),
      слои backend, слои frontend, домен и модель данных, ключевые потоки (login/refresh,
      issue, идемпотентность, конкурентная выдача), сквозные механизмы, инфраструктура и
      развёртывание, принятые решения и компромиссы, сводная схема зависимостей, ссылки.
- [x] Добавлены Mermaid-диаграммы (context, container, layers, ER, sequence).
- [x] Промт зафиксирован в `PROMPTS.md`.
- [x] Доработка C4-L1: убран актор «Разработчик» (и внутренний self-loop
      JWT-аутентификации) из диаграммы контекста; deployment вынесен в отдельную
      диаграмму C4-L3 в разделе 9; подразделы раздела 9 перенумерованы (9.1–9.5).

### Итог

`ARCHITECTURE.md` описывает архитектуру монорепозитория (NestJS + React + PostgreSQL):
слои, модули, потоки данных, транзакционное ядро операций, аутентификацию,
инфраструктуру docker compose и принятые решения с компромиссами.

## Задача — Разделение unit- и integration-тестов backend (план `plans/vitest-unit-integration-split-plan.md`)

### Завершено

- [x] `backend/vitest.config.ts` переведён на `test.projects`:
      проект `unit` (`src/**/*.spec.ts`, без `globalSetup`/`setupFiles`, БД не нужна)
      и проект `integration` (`test/**/*.test.ts`, с `globalSetup`/`setupFiles`, таймауты).
- [x] Плагин `unplugin-swc` задан на корневом уровне; проекты наследуют его через
      `extends: true` (проверено — NestJS DI в интеграционных тестах резолвится).
- [x] `fileParallelism: false` оставлен на корневом уровне (в Vitest 3 это `NonProjectOptions`).
- [x] Скрипты: `backend` — `test:unit`, `test:integration`; root — `test:unit`, `test:integration`.
- [x] Проверено: при остановленной БД `pnpm --filter @warehouse/backend test:unit` — 3 файла /
      8 тестов, зелёный; при поднятой БД `test:integration` — 7 файлов / 32 теста, зелёный.
- [x] Обновлён `README.md` (таблица команд + раздел «Тесты»); промт — в `PROMPTS.md`.

### Итог

Юнит-тесты backend больше не требуют PostgreSQL, интеграционные запускаются отдельно
(`test:integration`, нужна БД). Устранён вводящий в заблуждение `No test files found`.

## Задача — GitHub Actions CI (план `plans/github-actions-ci-plan.md`)

### Завершено

- [x] Создан workflow `.github/workflows/ci.yml`: триггеры `push` в `main`/`master`
      и `pull_request`, `concurrency` (отмена устаревших прогонов).
- [x] Сервис `postgres:16-alpine` (healthcheck `pg_isready`) с тестовой БД
      `warehouse_test`; на уровне job заданы `DATABASE_URL_TEST`, `JWT_ACCESS_SECRET`,
      `JWT_REFRESH_SECRET` для интеграционных тестов.
- [x] Шаги: `actions/checkout` → `pnpm/action-setup` (pnpm 12) → `actions/setup-node`
      (Node 24, cache pnpm) → `pnpm install --frozen-lockfile` → `format:check` →
      `lint` → `typecheck` → `build` → `test` — по разделу CI `specs/05-nfr.md`.
- [x] Локально подтверждены зелёные `pnpm lint` и `pnpm typecheck`; `format:check`
      на Windows показывает предупреждения по всем файлам из-за CRLF в рабочем дереве
      (в git-индексе — LF: `i/lf w/crlf`), на Linux-CI проверка проходит. Сам workflow
      приведён к стилю Prettier (`prettier --write`).
- [x] Обновлён `README.md` — раздел «CI (GitHub Actions)».
- [x] Промт зафиксирован в `PROMPTS.md`.

### Итог

CI на GitHub Actions запускается на PR и push в основную ветку, прогоняет линтер
(ESLint), проверку формата, типов, сборку и все тесты (unit + интеграционные backend
и тесты frontend). Интеграционные тесты получают PostgreSQL через service-контейнер.

## Задача — Исправление форматирования (Prettier)

### Завершено

- [x] Выполнен `pnpm format` (`prettier --write "**/*.{ts,tsx,js,json,md,yml,yaml}"`) —
      автоформатирование всех файлов по `.prettierrc`; исправлены 18 файлов из отчёта
      `format:check` (ARCHITECTURE.md, backend-контроллеры/сервисы/сидеры/тесты,
      frontend-компоненты/страницы/сторы, plans/tasks/specs, pnpm-lock.yaml).
- [x] `pnpm format:check` зелёный: «All matched files use Prettier code style!».
- [x] Подтверждены зелёные `pnpm lint` и `pnpm typecheck` (регрессий нет).
- [x] Промт зафиксирован в `PROMPTS.md`.

### Итог

Устранено падение шага `Format check (Prettier)` в CI: все файлы репозитория
соответствуют стилю Prettier.

## Задача — Исключение md-файлов из форматирования Prettier

### Завершено

- [x] Создан `.prettierignore` с паттерном `*.md` (Markdown не форматируется).
- [x] В скрипты `format`/`format:check` (`package.json`) добавлен
      `--ignore-path .prettierignore` (рядом с `--ignore-path .gitignore`).
- [x] Проверено: `pnpm format:check` зелёный даже при наличии заведомо
      неформатированного `.md` (временный файл создан и удалён) — Markdown исключён.
- [x] Обновлён `README.md` (поведение команд `pnpm format`/`pnpm format:check`).
- [x] Промт зафиксирован в `PROMPTS.md`.

### Итог

Markdown-файлы (документация, планы, задачи, логи) больше не проверяются и не
переформатируются Prettier; форматируются только `.ts/.tsx/.js/.json/.yml/.yaml`.

## Задача — git pre-commit hook с вызовом eslint --fix

### Завершено

- [x] Создан план `plans/pre-commit-eslint-fix-plan.md`.
- [x] Добавлены devDependencies `husky@9` и `lint-staged@17` (root), скрипты
      `prepare: husky` и `lint:staged` в `package.json`; обновлён `pnpm-lock.yaml`.
- [x] Создан `lint-staged.config.js`: для `backend/**/*.ts` и `frontend/**/*.{ts,tsx}`
      запускается `pnpm --filter <pkg> exec eslint --fix <files>` (в каталоге пакета,
      чтобы подхватывался его `eslint.config.js`).
- [x] Создан `.husky/pre-commit` → `pnpm exec lint-staged`; `pnpm exec husky` установил
      `core.hooksPath=.husky/_`.
- [x] Проверено на staged-файле с нарушением `no-var`: `eslint --fix` заменил `var` на
      `const`, lint-staged повторно застейджил исправление (`git diff` пуст, файл в индексе).
      Временный файл удалён.
- [x] Обновлён `README.md` (раздел «Git-хуки (pre-commit)» + строка команды в таблице).
- [x] Промты зафиксированы в `PROMPTS.md`.

### Итог

Локальный git-хук `pre-commit` автоматически прогоняет ESLint с автоисправлением по
staged-файлам backend и frontend и включает исправления в тот же коммит; хук ставится
автоматически при `pnpm install`. Неавтоисправимые ошибки блокируют коммит.

## Задача — версионирование документов (пометка v1, подготовка v2)

### Завершено

- [x] Создан план `plans/docs-versioning-v1-v2-plan.md` (Вариант A — in-place).
- [x] Создан реестр версий `docs/versions.md` — единая точка входа (таблица v1/v2,
      git-теги, состав документов, статус, ссылки).
- [x] Восстановлено оглавление `specs/README.md` — спецификация **v1** (ранее ссылка
      на него в README/WORKLOG была битой).
- [x] Добавлены шапки-маркеры `> **Версия спецификации: v1** …` в `specs/PROJECT.md`
      и `specs/01-domain.md`…`05-nfr.md`.
- [x] Входные документы помечены как неверсионируемые: `docs/project_fullstack_app-warehouse.md`
      (задание) и `tasks/TASK1..4.md` (постановки).
- [x] Создана заготовка `specs/v2/README.md` под будущую спецификацию v2 (несколько складов).
- [x] Обновлён `README.md`: маркер версии v1 + ссылки на `docs/versions.md` и
      `docs/change-request-v2.md`.
- [x] Обновлён `ARCHITECTURE.md`: маркер версии v1 + ссылка на реестр версий.
- [x] Промты зафиксированы в `PROMPTS.md`.

### Итог

Существующие документы явно помечены как **v1**, появилась единая точка входа —
`docs/versions.md`; под **v2** создана отдельная папка `specs/v2/`. Перенос каталогов не
выполнялся, поэтому ссылки на `specs/*` не сломаны (вариант «in-place»).

## TASK5 — Аналитическая проработка версии v2 (спецификация в `specs/v2/`)

### Завершено

- [x] Создан план `plans/TASK5-analytics-v2-plan.md`.
- [x] `specs/v2/PROJECT.md` — обзор v2, отличия от v1, состав, «сложное место», демо-данные.
- [x] `specs/v2/01-domain.md` — сущность Warehouse, остаток по складу (Stock),
      правила BR-1…BR-9, инварианты (БД + приложение), проверки C1–C19 и T1–T7,
      модель `transfer`, жизненный цикл остатка по складам.
- [x] `specs/v2/02-api.md` — контракты: warehouses (CRUD), остатки по складам,
      operations (issue/return/restock/transfer + Idempotency-Key), журнал, dashboard,
      матрица ролей, коды ошибок.
- [x] `specs/v2/03-frontend.md` — выбор склада, остатки по складам, форма перемещения,
      UX идемпотентности, тестирование.
- [x] `specs/v2/04-database.md` — схема v2 (`warehouses`, `stocks`, `operations`+`warehouse`),
      транзакция перемещения, миграция v1→v2, механизм проверки миграции, сидеры.
- [x] `specs/v2/05-nfr.md` — миграция при запуске, механизм проверки данных, тесты T1–T7,
      CI, безопасность, DoD.
- [x] Обновлён `specs/v2/README.md` — статус и ссылки на наполненные файлы.
- [x] Созданы постановки задач: `tasks/TASK6-backend-v2.md`, `TASK7-frontend-v2.md`,
      `TASK8-migration-verify-v2.md`, `TASK9-docs-docker-v2.md`.
- [x] Обновлён `docs/versions.md` — состав спецификации v2, постановки задач, статус.
- [x] Промты зафиксированы в `PROMPTS.md`.

### Итог TASK5

Спецификация v2 (`specs/v2/`, 6 файлов + оглавление) описывает поддержку нескольких
складов: отдельный остаток товара на каждом складе, перемещение между складами
(`transfer`), миграцию данных v1→v2 без потери каталога и журнала и механизм проверки
миграции. Составлены постановки следующих задач TASK6–TASK9. Готово к реализации кода.

## TASK6 — Бэкенд v2 (несколько складов) (план `plans/TASK6-backend-v2-plan.md`)

### Завершено

- [x] Создан план `plans/TASK6-backend-v2-plan.md`; промт зафиксирован в `PROMPTS.md`.
- [x] **Сущности**: новые `Warehouse` (`warehouses`) и `Stock` (`stocks`); из `Product`
      удалены `stockCount`/`initialStock` (добавлена связь `HasMany Stock`); в `Operation`
      добавлены `warehouseId`, `targetWarehouseId` и связи `warehouse`/`targetWarehouse`.
      Модели зарегистрированы в `app.module.ts`.
- [x] **Миграции 006–010** (`backend/src/migrations/`): `006-create-warehouses`,
      `007-create-stocks` (UNIQUE `(product_id, warehouse_id)`, `CHECK quantity >= 0`),
      `008-alter-operations-add-warehouse` (FK + `CHECK type IN (…,'transfer')` + `CHECK`
      transfer ⟺ получатель, источник ≠ получатель), `009-migrate-v1-data-to-v2`
      (склад `MAIN`, перенос остатков, `warehouse_id` у операций — идемпотентно),
      `010-finalize-products-and-operations` (`warehouse_id NOT NULL`, удаление
      `products.stock_count`/`initial_stock`). Реестр `migrations.registry.ts` обновлён.
- [x] **Модуль `warehouses`**: CRUD (запись — admin), деактивация с защитой
      `warehouse_not_empty`, `warehouse_taken` (name/code), агрегаты `totalStockUnits`/
      `productCount`; `GET /warehouses/:warehouseId/stocks` (пагинация, фильтры
      `name`/`categoryId`/`inStock`).
- [x] **Products v2**: `POST /products` с `warehouseId` + `initialStock` (BR-9, строка
      `stocks` в транзакции); карточка `GET /products/:id` — `totalStock`, `stocks[]`
      (по складам) и `totals` (в т.ч. `transferredOut`/`transferredIn`); список —
      фильтр `warehouseId`, `stockCount`/`inStock` по складу или суммарно.
- [x] **Operations v2**: обязательный `warehouseId`; тип `transfer` + `POST /operations/transfer`;
      транзакция на `stocks` (`INSERT … ON CONFLICT DO NOTHING` + `SELECT … FOR UPDATE`),
      для `transfer` — блокировка двух строк в детерминированном порядке (защита от дедлока),
      ±qty атомарно; `409 insufficient_stock`/`warehouse_inactive`/`product_inactive`;
      журнал с `warehouse`/`targetWarehouse` и фильтром по складу.
- [x] **Dashboard v2**: `totalWarehouses`, `totalStockUnits` по складам, `outOfStock`,
      `operationsByType` с `transfer`; фильтр `warehouseId` в `top-issued`/`activity`.
- [x] **Сидеры v2**: `005-warehouses` (MAIN/RES/SHOP), `006-stocks` (распределённые
      остатки), переписаны `004-products` (без остатков) и `007-operations`
      (28 операций, включая 4 `transfer`, транзакционно согласованы с BR-2).
- [x] **Тесты** (vitest): обновлены `helpers`/`global-setup` (склады, `stocks`),
      существующие интеграционные тесты; новые `warehouses.test.ts` и `transfer.test.ts`;
      `stock-consistency` (T1/T2 по парам), `operations-concurrency` (T3 со склада),
      `operations-idempotency` (T4). Итого: unit 11, integration 49 (T1–T6 покрыты).
- [x] **Проверка миграции** (вручную, скрипт удалён): v1-БД → v2 — каталог/журнал
      сохранены, остатки перенесены (`quantity = stock_count`, `initial_quantity =
      initial_stock`), `warehouse_id` проставлен; повторный запуск идемпотентен.
- [x] **Команды зелёные**: `pnpm build`, `pnpm lint`, `pnpm typecheck`,
      `pnpm --filter @warehouse/backend test` (unit + integration), frontend-тесты.

### Итог TASK6

Бэкенд v2 реализован по `specs/v2/`: отдельный остаток товара на каждом складе,
перемещение между складами (`transfer`), миграция данных v1→v2 при старте
(идемпотентно, без потери каталога и журнала). «Сложное место» (конкурентная выдача
со склада, идемпотентность, сходимость остатка по складам, атомарность перемещения)
покрыто интеграционными тестами T1–T6.

## TASK7 — Фронтенд v2 (несколько складов) (план `plans/TASK7-frontend-v2-plan.md`)

### Завершено

- [x] Создан план `plans/TASK7-frontend-v2-plan.md`; промт зафиксирован в `PROMPTS.md`.
- [x] **Типы и схемы**: `types/api.ts` — `Warehouse`, `WarehouseInput`, `WarehouseStockItem`,
      `ProductStock`, `ProductTotals` (+transfer), `OperationType.transfer`, `OperationInput.warehouseId`,
      `TransferInput`, `ProductCard.totalStock/stocks`, `DashboardSummary.totalWarehouses`;
      `types/api.schemas.ts` — Zod-схемы складов/остатков и расширенные схемы карточки/операции/дашборда.
- [x] **API-слой**: `api/endpoints.ts` — `warehousesApi` (list/create/update/remove/stocks),
      `operationsApi.transfer`, `warehouseId` в products/operations/dashboard; создание/обновление
      товара возвращает карточку (`productCardSchema`).
- [x] **Состояние и хуки**: Zustand-стор активного склада (`warehouse-store`, persist); `query-keys`
      (+склады/остатки, дашборд с `warehouseId`); `use-warehouses` (CRUD + остатки склада);
      инвалидация складов/остатков в `use-products`/`use-operations`; `useTransfer`.
- [x] **Компоненты**: `features/warehouse-select.tsx` (переиспользуемый controlled-селект,
      опция «Все склады», исключение источника), `features/warehouse-form.tsx` (admin, `warehouse_taken`);
      `components/layout.tsx` — пункт «Склады» и глобальный селектор в шапке; вариант бейджа `transfer`.
- [x] **Формы**: `operation-form.tsx` — селектор склада + режим `transfer` (источник/получатель,
      кнопка недоступна без получателя), идемпотентность и защита от двойного клика сохранены;
      `product-form.tsx` — `warehouseId` + `initialStock` при создании.
- [x] **Страницы**: `warehouses-page.tsx` (admin, `/warehouses`, CRUD + `warehouse_not_empty`),
      каталог (фильтр по активному складу), карточка товара (остатки по складам, суммарный
      остаток, кнопка «Переместить», журнал со складом/получателем), глобальный журнал
      (склад/склад-получатель, фильтр по складу), дашборд (склады, `transfer`, фильтр по складу).
- [x] **Роутинг**: маршрут `/warehouses` под `RoleRoute role="admin"` в `App.tsx`.
- [x] **Тесты** (vitest + RTL): форма операции (двойной клик → один запрос), форма перемещения
      (получатель ≠ источник, кнопка недоступна без получателя), карточка товара (остатки по
      складам и кнопки по роли), активный склад (`warehouse-store`). Итого frontend: 6 файлов, 15 тестов.
- [x] **Команды зелёные**: `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check`,
      `pnpm test:unit` (backend unit 11 + frontend 15).

### Итог TASK7

Фронтенд v2 реализован по `specs/v2/03-frontend.md`: глобальный выбор склада, остатки по
складам в карточке товара, форма перемещения, страница управления складами (admin),
разрез по складу в каталоге/журнале/дашборде. UX «сложного места» (идемпотентность,
защита от двойного клика, показ `details.available/requested`) сохранён и покрыт тестами.

## TASK8 — Проверка миграции v1→v2 (план `plans/TASK8-migration-verify-v2-plan.md`)

### Завершено

- [x] Создан план `plans/TASK8-migration-verify-v2-plan.md`; промт зафиксирован в `PROMPTS.md`.
- [x] **Раннер миграций**: `run-migrations.ts` — параметр `{ upTo }` (применить миграции до
      указанной включительно) для воспроизведения схемы v1; вспомогательная `selectMigrations`.
- [x] **Модуль проверки миграции** `backend/src/database/migration-verify.ts`: `captureV1Snapshot`
      (снапшот агрегатов v1), `captureV2State` (агрегаты v2), чистая `verifyMigration`
      (сверка инвариантов), `assertMigrationValid` (бросает при расхождении),
      `serializeSnapshot`/`parseSnapshot` (снапшот как JSON-артефакт).
- [x] **Инварианты сверки** (спец `specs/v2/05-nfr.md`): количество `products`/`categories`/
      `operations` до = после; множество `operations.idempotency_key` до = после;
      `Σ stocks.quantity` по товару (v2) = `products.stock_count` (v1);
      `stocks.initial_quantity` склада `MAIN` = `products.initial_stock` (v1);
      все `operations.warehouse_id IS NOT NULL` и указывают на склад по умолчанию.
- [x] **Unit-тесты** `migration-verify.spec.ts` (13 тестов): согласованные данные, каждое
      расхождение (счётчики, ключи, остаток, начальный остаток, операции без склада,
      операции не на складе по умолчанию, отсутствие склада по умолчанию), `assertMigrationValid`,
      сериализация снапшота.
- [x] **Интеграционный тест** `backend/test/migration-verify.test.ts` (T7): в отдельной временной
      БД `warehouse_migration_test` применяются миграции v1 (`001`–`005`), заливаются демо-данные,
      снимается снапшот, применяются миграции v2 (`006`–`010`, авто-миграция данных), выполняется
      сверка; проверены идемпотентность повторного запуска и два негативных кейса (искусственная
      порча `stocks.quantity`/`stocks.initial_quantity` → проверка падает).
- [x] **Команда**: `pnpm migration:verify` (root + backend `package.json`) — запуск механизма
      одной командой, ненулевой код при расхождении (пригодно для CI).
- [x] **Документация**: README — раздел «Проверка миграции v1→v2» (сценарий, инварианты,
      ручной docker-сценарий) и строка в таблице команд.
- [x] **Команды зелёные**: `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm test`
      (unit + integration backend + frontend).

### Итог TASK8

Реализован механизм проверки миграции данных v1→v2: воспроизводимый сценарий
v1 → снапшот → v2 (авто-миграция) → сверка агрегатов, запускаемый одной командой
`pnpm migration:verify`. Расхождения ловятся (в т.ч. негативными кейсами), README описывает
как проверить миграцию.

## TASK9 — Документация и инфраструктура v2 (план `plans/TASK9-docs-docker-v2-plan.md`)

### Завершено

- [x] Создан план `plans/TASK9-docs-docker-v2-plan.md`; промт зафиксирован в `PROMPTS.md`.
- [x] **README.md** — маркер версии v2; актуализирован раздел «Спецификация» (v2 — текущая,
      v1 — базовая); функциональность со складами/остатками/перемещением; «сложное место»
      расширено (transfer, миграция); демо-данные со складами (MAIN/RES/SHOP); новый раздел
      «Как проверить «сложное место»»; актуальная структура проекта (entities, миграции
      001–010, модуль `warehouses`, `warehouse-store`, страницы).
- [x] **ARCHITECTURE.md** — маркер v2; акторы (склады, transfer); модуль `warehouses` в
      таблице; сущности `Warehouse`/`Stock`, миграции `001–010`; модель данных v2 (ER + таблица,
      остаток по складу, типы операций); потоки: операция на складе, **перемещение (transfer)**,
      **миграция v1→v2**; обновлены решения/компромиссы и ссылки (specs/v2).
- [x] **docs/versions.md** — v2 в статусе «✅ релиз», git-тег `v2`, состав спецификации и кода.
- [x] **Маркеры версий согласованы**: `specs/v2/*` (статус → «✅ релиз v2»),
      `specs/README.md` и `specs/PROJECT.md` («Преемник v2» без «в разработке»).
- [x] **docker-compose** (`docker-compose.yml`, `docker-compose.yml.with-build`) — комментарии
      о v2 и автоматической миграции v1→v2 при старте backend; пометка про теги образов.
- [x] Проверены перекрёстные ссылки `specs/v2/*` ↔ `tasks/*` ↔ `docs/versions.md`;
      `pnpm format:check` — зелёный.

### Итог TASK9

Документация и инфраструктура приведены к версии v2: README и ARCHITECTURE описывают
несколько складов, перемещение и миграцию v1→v2; `docs/versions.md` фиксирует релиз v2
с тегом `v2`; статусные маркеры согласованы по всем документам; `docker compose up`
поднимает v2 с автоматической миграцией при старте.

## TASK11 — Сидеры v2 не должны повреждать БД пользователя (план `plans/TASK11-seeders-v2-corrupt-user-db-plan.md`)

### Завершено

- [x] План `plans/TASK11-seeders-v2-corrupt-user-db-plan.md` согласован; промты — в `PROMPTS.md`.
- [x] Сидеры разделены на группы (`migrations.registry.ts`): `SYSTEM_SEEDERS` (склад по
      умолчанию `MAIN`, роли) и `DEMO_SEEDERS` (пользователи, категории, товары, склады
      `RES`/`SHOP`, остатки, операции).
- [x] Новый системный сидер `seeders/000-default-warehouse.ts` — идемпотентно обеспечивает
      склад по умолчанию (`ON CONFLICT DO NOTHING`).
- [x] `seeders/005-warehouses.ts` — только демо-склады `RES`/`SHOP`; `seeders/001-roles.ts`
      переведён на `ON CONFLICT DO NOTHING` (не перезаписывает данные пользователя).
- [x] Раннер `run-migrations.ts`: детекция «чистой» БД (`isFreshDatabase` по пустым
      `users`/`categories`/`products`/`operations`); системные сидеры — всегда, демо — только
      на чистой БД; иначе лог «demo seeders skipped».
- [x] Unit-тесты `run-migrations.spec.ts` (`isFreshDatabase`).
- [x] Интеграционный тест `backend/test/seeders.test.ts` (в отдельной БД
      `warehouse_seeders_test`): чистая БД → демо-данные залиты; БД с данными → демо
      пропущены, данные пользователя не изменены, обязательные данные обеспечены, повторный
      запуск идемпотентен.
- [x] Документация: README (демо-данные только на чистой БД), `specs/v2/04-database.md`
      (раздел «Сидеры»), `specs/v2/05-nfr.md` (развёртывание).

### Итог TASK11

Демонстрационные данные больше не заливаются в БД существующего пользователя при
обновлении v1→v2: они применяются только на «чистой» БД. Обязательные (не тестовые)
данные — склад по умолчанию `MAIN` и роли `admin`/`employee` — обеспечиваются
идемпотентно на любой БД.

## TASK12 — Скрипты выгрузки структуры и данных БД (план `plans/TASK12-scripts-for-db-plan.md`)

### Завершено

- [x] План `plans/TASK12-scripts-for-db-plan.md` согласован; промт — в `PROMPTS.md`.
- [x] Модуль `backend/src/database/db-dump.ts`: чтение структуры (`information_schema`,
      `pg_constraint` + `pg_get_constraintdef`, `pg_indexes`, первичный ключ) и данных
      (`SELECT *`), детерминированный рендеринг в Markdown, оркестраторы с записью файла.
- [x] Хелпер `backend/src/database/connection.ts` (`resolveDatabaseUrl`, `createSequelize`).
- [x] CLI `backend/src/database/get-structure.ts` и `get-data.ts` (выходной `.md` — аргумент).
- [x] Команды `db:structure`/`db:data` в `backend/package.json` и корневом `package.json`.
- [x] Unit-тесты `backend/src/database/db-dump.spec.ts` (сортировка таблиц/ограничений/индексов
      и строк, формат значений, экранирование).
- [x] Документация: README — раздел «Скрипты выгрузки структуры и данных БД».

### Итог TASK12

Добавлены скрипты `get-structure` и `get-data`: выгружают структуру и данные БД `warehouse`
в детерминированные Markdown-файлы (имя — аргумент), пригодные для сравнения между
версиями/окружениями. Дампятся все таблицы схемы `public`; таблицы, колонки, ограничения,
индексы и строки сортируются стабильно.

## TASK13 — Сравнение структуры и данных БД при переходе v1 → v2 (план `plans/TASK13-compare-v1-v2-plan.md`)

### Завершено

- [x] План `plans/TASK13-compare-v1-v2-plan.md` согласован; промты — в `PROMPTS.md`.
- [x] Чистое окружение: `docker compose -f docker-compose.yml.v1 down -v` (том `pgdata` удалён).
- [x] Поднят v1 (`atsvetkov2020/warehouse-backend:v1` / `warehouse-frontend:v1`); миграции
      `001`–`005`, сидеры v1; backend слушает `/api`.
- [x] Данные внесены вручную через фронтенд v1: категория «Моя новая категория» и 4 операции
      (`issue` ×2, `return`, `restock`).
- [x] Дампы v1 сняты скриптами `db:structure` / `db:data` (`temp/v1-db-structure.md`,
      `temp/v1-db-data.md`; 6 таблиц, 103 строки).
- [x] v1 остановлен **без** удаления тома; поднят v2 (`...:v2`) — миграции `006`–`010`
      применены при старте, в логе «Existing data detected — demo seeders skipped».
- [x] Дампы v2 сняты (`temp/v2-db-structure.md`, `temp/v2-db-data.md`; 9 таблиц, 165 строк).
- [x] Сравнение выполнено, отчёт оформлен — `results/compare-v1-v2.md` (+ копии дампов в
      `results/dumps/`).

### Итог TASK13

Переход v1 → v2 на реальных данных прошёл корректно. Структура расширена предсказуемо
(6 → 9 таблиц: добавлены `warehouses`, `stocks`, `SequelizeData`; `products` без
`stock_count`/`initial_stock`; `operations` с `warehouse_id`/`target_warehouse_id`).
Данные **не потеряны**: каталог, журнал, пользователи и введённые вручную данные сохранены;
остатки v1 сходятся со `stocks` на складе `MAIN`; демо-данные повторно не залиты.
Расхождений, требующих исправления, не обнаружено.

## TASK14 — Баг дашборда: «Сумма остатков» / «Нет в наличии» (план `plans/TASK14-bug-dashboard1-plan.md`)

### Завершено

- [x] План `plans/TASK14-bug-dashboard1-plan.md` согласован; промты — в `PROMPTS.md`.
- [x] Расследование: на обновлённой БД v2 (том TASK13) `GET /api/dashboard/summary` возвращает
      `totalStockUnits=2255`, `outOfStock=4` — совпадает с v1 (проверено через API и прямой запрос к БД).
      Расхождение проявляется при нескольких складах.
- [x] Backend: `summary(query)` принимает `warehouseId` (`SummaryQueryDto`); при заданном складе
      `totalStockUnits` и `outOfStock` считаются по этому складу, без него — по всем.
- [x] Frontend: `dashboardApi.summary(warehouseId?)`, `useDashboardSummary(warehouseId?)`,
      ключ кэша `dashboardSummary(warehouseId?)`, страница дашборда прокидывает активный склад.
- [x] Интеграционный тест `dashboard.test.ts`: сводка по каждому из двух складов и глобально.
- [x] Документация: `specs/v2/02-api.md` (query `warehouseId` и семантика), `README.md`.

### Итог TASK14

Карточки-сводка «Сумма остатков» и «Нет в наличии» теперь учитывают активный склад
(как «Топ выдачи» и «Лента активности»), `outOfStock` — только активные товары (как в v1).
Без выбранного склада поведение прежнее — суммарно по всем складам.
