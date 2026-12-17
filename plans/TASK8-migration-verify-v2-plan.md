# План: TASK8 — Проверка миграции v1→v2

> **Версия: неверсионируемый** · Тип: план работ.
> Задача: [`tasks/TASK8-migration-verify-v2.md`](../tasks/TASK8-migration-verify-v2.md)
> Спецификация: [`specs/v2/05-nfr.md`](../specs/v2/05-nfr.md)

## Цель

Реализовать **механизм проверки миграции** данных развёрнутой системы v1 на v2:
сценарий «v1 → снапшот → v2 (авто-миграция) → сверка агрегатов», запускаемый
одной `pnpm`-командой, пригодный для CI и падающий с ненулевым кодом при любом
расхождении.

## Входные данные

- [`tasks/TASK8-migration-verify-v2.md`](../tasks/TASK8-migration-verify-v2.md) — постановка.
- [`docs/change-request-v2.md`](../docs/change-request-v2.md) — требование проверки миграции.
- [`specs/v2/05-nfr.md`](../specs/v2/05-nfr.md) — инварианты миграции, форма реализации (T7).
- Миграции `006`–`010` (`backend/src/migrations`) и раннер `backend/src/database/run-migrations.ts`.

## Проверяемые инварианты

1. Количество `products`, `categories`, `operations` до = после.
2. Множество `operations.idempotency_key` до = после (журнал целостен).
3. `Σ stocks.quantity` по каждому товару (v2) = `products.stock_count` (v1).
4. `stocks.initial_quantity` склада по умолчанию (`MAIN`) = `products.initial_stock` (v1).
5. Все `operations.warehouse_id IS NOT NULL` и указывают на склад по умолчанию.

## Подход к проверке

Проверка воспроизводит обновление v1→v2 на реальной PostgreSQL: в отдельной временной БД
применяется схема v1 и демо-данные, снимается снапшот агрегатов, затем применяются миграции
v2 и агрегаты сверяются по инвариантам. Запуск — одной командой `pnpm migration:verify`;
любое расхождение даёт ненулевой код (пригодно для CI).

## Принятые решения/ограничения

1. **Модуль сверки** `backend/src/database/migration-verify.ts` — независимая от NestJS
   логика: `captureV1Snapshot`, `captureV2State`, `verifyMigration` (чистая функция),
   `assertMigrationValid`, `serializeSnapshot`/`parseSnapshot` (снапшот агрегатов как JSON).
2. **Воспроизведение v1** — новый параметр `runMigrations(sequelize, { upTo })` применяет
   миграции только до `005` включительно; временная БД `warehouse_migration_test` создаётся
   в тесте.
3. **Форма** — интеграционный тест `backend/test/migration-verify.test.ts` (T7).
4. **Негативный кейс** — в unit-спеке (все виды расхождений) и в интеграционном тесте
   (искусственная порча `stocks.quantity`/`initial_quantity` → проверка падает).
5. **Идемпотентность** — повторный прогон миграций не меняет данные и не ломает сверку.

Ограничения:

- Требуется доступный PostgreSQL с правами `CREATEDB` (создание/удаление временной БД).
- PostgreSQL ≥ 13 (используется `DROP DATABASE ... WITH (FORCE)`).
- Временная БД имеет фиксированное имя — прогон рассчитан на последовательный запуск.

## Шаги

### 1. План и фиксация промта
- Создать `plans/TASK8-migration-verify-v2-plan.md` (этот файл).
- Зафиксировать промт в [`PROMPTS.md`](../PROMPTS.md) (сверху).

### 2. Раннер миграций
- `run-migrations.ts`: параметр `{ upTo }` — применить только миграции до указанной
  включительно (для воспроизведения схемы v1).

### 3. Модуль проверки миграции
- `migration-verify.ts`: типы `V1Snapshot`/`V2State`/`MigrationDiscrepancy`,
  функции захвата агрегатов и чистая `verifyMigration` + `assertMigrationValid`.

### 4. Тесты
- Unit: `migration-verify.spec.ts` — все инварианты + негативные кейсы (без БД).
- Integration: `migration-verify.test.ts` — сценарий v1→v2 на реальных данных + негативный кейс.

### 5. Команда и документация
- `pnpm migration:verify` (backend + root `package.json`).
- README: раздел «Как проверить миграцию v1→v2».
- WORKLOG.md — запись.

## Критерии готовности (DoD)

- Механизм запускается одной командой `pnpm migration:verify`.
- Сценарий v1 → v2 → сверка проходит на реальных данных.
- Тест падает при искусственном расхождении (негативный кейс покрыт).
- `pnpm build` / `lint` / `typecheck` / `test` — зелёные.
- README, PROMPTS.md, WORKLOG.md обновлены.
