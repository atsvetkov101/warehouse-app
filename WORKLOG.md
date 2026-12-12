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
