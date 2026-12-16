# 05. Нефункциональные требования

> **Версия спецификации: v1** · Статус: ✅ релиз v1 · Преемник: [v2](./v2/README.md)
> Реестр версий: [`docs/versions.md`](../docs/versions.md)

## Развёртывание и запуск

- **`docker compose up`** поднимает всё в чистом окружении без ручной настройки:
  - `db` — `postgres:16-alpine`, volume `pgdata`, healthcheck.
  - `backend` — Node.js 24, NestJS; при старте сам запускает миграции → сидеры →
    слушает порт (напр. 3000). Зависит от `db` (healthcheck).
  - `frontend` — сборка Vite (или dev-сервер Vite) с проксированием `/api` на backend.
- Конфигурация — только через **env** (`.env` / переменные compose): `DATABASE_URL`,
  `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `PORT` и т.п. Секреты не коммитятся.
- **Данные переживают перезапуск** — volume `pgdata` (см. 04-database).

## Документация API

- Живая страница Swagger/OpenAPI на **`/api/docs`** (NestJS `@nestjs/swagger`).
- Генерируется из декораторов/DTO — всегда актуальна по отношению к коду.

## Тестирование

Фреймворк — **Vitest 5** (+ `@vitest/coverage-v8`).

### Unit (`*.spec.ts`)

- Доменная логика: расчёт изменения остатка по типу операции, валидация DTO,
  генерация/сброс idempotency key (фронт), нормализация ошибок.
- Мокаем границы (время, сеть, БД-репозитории), не приватные детали.
- Фикстуры — фабриками (`makeProduct({ stockCount: 1 })`).

### Интеграционные (`*.test.ts`)

- На реальном PostgreSQL (test-контейнер / test-БД через sequelize-cli).
- Критичные для «сложного места»:
  - **T1** `stock-consistency` — после M операций сверяет `stock_count` с формулой BR-2
    по всем товарам + проверяет отсутствие отрицательных остатков.
  - **T3** конкурентный — 2 параллельных `issue` последней единицы: ровно один 201/200,
    один 409 `insufficient_stock`.
  - **T4** идемпотентность — 2 запроса с одним `Idempotency-Key`: одна операция, оба ответа успешные.
  - CRUD, поиск/фильтры, ролевые 403, soft-delete товара, `category_in_use`.

### Покрытие

- Цель — покрыть **сложное место** (конкурентность, идемпотентность, сходимость) полностью.
- `pnpm test:coverage` — отчёт v8; порог по core-модулям (operations service) — высокий.

## CI (GitHub Actions)

- Запускается на PR и push в основную ветку:
  1. Установка зависимостей (`pnpm install`).
  2. `pnpm format:check` (Prettier).
  3. `pnpm lint` (ESLint).
  4. `pnpm typecheck` (tsc).
  5. `pnpm build`.
  6. `pnpm test` (unit + интеграционные; для интеграционных поднимается сервис PostgreSQL
     через GitHub Actions service container).
- CI красный → merge запрещён (branch protection).

## Качество кода

- `strict: true` + `noUncheckedIndexedAccess` + `exactOptionalPropertyTypes`.
- Без `any`, без `enum` (`as const`), branded types для доменных примитивов (CODINGSTYLE).
- Публичное поведение — в README; архитектура — в ARCHITECTURE.md.

## Безопасность

- Пароли — bcrypt (cost 10), хеши в БД; в ответах API `passwordHash` никогда не сериализуется.
- JWT: разные секреты для access/refresh; access TTL 15 мин, refresh 7 дней.
- Ролевые guard'ы на backend (не только на фронтенде) — 403 для недопустимых операций (C8).
- Валидация внешних данных на границе (Zod/class-validator) до попадания в домен.
- Не логировать env-переменные и секреты.

## Производительность (v1, ориентир)

- Поиск по каталогу — выраженный индекс по `LOWER(name)`, индекс по `category_id`.
- Журнал по товару — индекс `(product_id, created_at DESC)`.
- Pagination на всех списках (нет «выгрузить всё»).
- Для v1 достаточно без кэширования; дашборд-агрегаты считаются по запросу (объёмы demo-малые).

## Наблюдаемость

- Структурированный лог (NestJS Logger) с уровнем; ошибки — с контекстом (endpoint, userId, idempotencyKey).
- Без логирования секретов и содержимого паролей/токенов.

## Критерии готовности (Definition of Done)

- `pnpm build` — без ошибок и предупреждений.
- Все тесты проходят (unit + интеграционные), сложное место покрыто.
- `docker compose up` — поднимает всё, демо-данные загружены, вход работает.
- Swagger на `/api/docs` отражает все endpoint'ы.
- GitHub Actions — lint + typecheck + build + test зелёные.
- README: запуск, логины демо-пользователей, как проверить сложное место.
- WORKLOG.md — запись по каждому завершённому пункту.
