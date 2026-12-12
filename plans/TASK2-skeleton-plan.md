# План: TASK2 — Скелет приложения

## Цель

Сформировать **скелет** full-stack приложения «Склад» (backend + frontend + БД)
по спецификации `specs/`: структура проекта, все команды package.json работают,
контракты между бэком и фронтом созданы.

Входные данные: `tasks/TASK2-skeleton.md`, `specs/*`, `docs/ai/CODINGSTYLE.md`, `README.md`.

## Стек (из TASK2)

- Node.js 24, TypeScript ^5.7.3, NestJS 12
- PostgreSQL 16 (`postgres:16-alpine`, Docker), Sequelize 6.37.8 + sequelize-typescript
  - @nestjs/sequelize, sequelize-cli (миграции/сидеры)
- pnpm, ESLint ^10 + @typescript-eslint, Prettier ^3
- Vitest 5 + @vitest/coverage-v8, vite ^8.3 — unit `*.spec.ts`, интеграционные `*.test.ts`
- Frontend: React (Vite, TanStack Query, Zustand, React Router — по `specs/03`)

## Шаги

### 1. Корень репозитория — workspace

- `package.json` (root, private): pnpm workspace (`backend/`, `frontend/`),
  проксирующие команды: `build`, `dev`, `start`, `test`, `lint`, `lint:fix`,
  `format`, `format:check`, `typecheck`, `test:coverage`.
- `pnpm-workspace.yaml`, `.gitignore` (node_modules, dist, coverage, .env),
  `.env.example` (DATABASE_URL, JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, PORT).
- Корневые конфиги: `.eslintrc`/eslint.config (ESLint 10 flat, @typescript-eslint),
  `.prettierrc`, shared tsconfig base.

### 2. Backend — `backend/` (NestJS 12)

- `nest new`-структура: `src/main.ts` (глобальный prefix `/api`, ValidationPipe,
  CORS), `app.module.ts`.
- Модули-заготовки (пустая каркасная логика — только структура + контракты):
  - `auth` (login/refresh/me, JWT guard)
  - `categories`, `products`, `operations`, `dashboard`
  - `common` (guards, filters, decorators), `database` (SequelizeConfig, connection)
- Сущности Sequelize (sequelize-typescript) по `specs/04-database.md`:
  `role`, `user`, `category`, `product`, `operation` (snake_case, UUID, constraints).
- Миграции sequelize-cli `src/migrations/001…005` (обратимые, по 04-database).
- Сидеры-заглушки `src/seeders/` (роли admin/employee, admin-пользователь —
  минимум для демо входа; полный набор демо-данных — следующая задача).
- `package.json` команды: `dev`, `build`, `start`, `migrate:up`, `migrate:down`,
  `seed`, `test`, `test:coverage`, `lint`, `typecheck`, `format`.
- Интеграционный тест-заглушка `*.test.ts` + unit `*.spec.ts` (проходят на тест-БД).

### 3. Frontend — `frontend/` (React + Vite)

- Vite + React 18 + TS strict, структура по `specs/03-frontend.md`:
  `src/api/`, `src/stores/`, `src/hooks/`, `src/components/`, `src/pages/`,
  `src/lib/idempotency.ts`, `src/types/`.
- Контракт-типы `src/types/api.ts` — зеркало `specs/02-api.md` (request/response
  по каждому endpoint) — **это контракт между бэком и фронтом**.
- HTTP-клиент `src/api/client.ts` (Bearer, refresh на 401, нормализация ошибок).
- Каркасные страницы: `/login`, `/` (каталог-заглушка), `App.tsx` с роутером.
- `package.json` команды: `dev`, `build`, `preview`, `test`, `typecheck`, `lint`.
- Vite-прокси `/api` → backend (dev).

### 4. Docker и окружение

- `Dockerfile.backend`, `Dockerfile.frontend` (сборка + serve),
  `docker-compose.yml`: `db` (postgres:16-alpine, volume `pgdata`, healthcheck),
  `backend` (зависит от db, при старте migrate + seed), `frontend`.

### 5. Качество и проверки

- `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm build`, `pnpm test`
  — всё зелёное на уровне скелета.
- README: обновить раздел запуска скелета (команды, структура).

## Done (из TASK2)

- [ ] Структура проекта создана (backend + frontend + БД).
- [ ] Все команды package.json созданы и выполняются успешно (build/start/dev/test/lint/…).
- [ ] Контракты между бэком и фронтом созданы (типизированный API-контракт, Swagger-заготовка).

## Вне рамок скелета (следующие задачи)

- Полная бизнес-логика операций (транзакция FOR UPDATE, идемпотентность).
- Полный набор демо-данных (50+ товаров, 20+ операций).
- GitHub Actions CI, полный набор интеграционных тестов T1–T5.
