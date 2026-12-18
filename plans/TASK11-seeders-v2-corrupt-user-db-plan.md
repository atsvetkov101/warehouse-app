# План: TASK11 — сидеры v2 не должны повреждать БД пользователя

## Цель

Исключить попадание демонстрационных (тестовых) данных в БД пользователя при
обновлении v1→v2 (или запуске над непустой БД), сохранив при этом обязательные
(не тестовые) данные — склад по умолчанию и роли. На чистой (fresh) БД демо-данные
загружаются как прежде (`docker compose up` из чистого окружения).

## Проблема

Раннер `runMigrationsAndSeeders` ([`backend/src/database/run-migrations.ts`](../backend/src/database/run-migrations.ts:79))
при каждом старте выполняет все сидеры `SEEDERS`
([`backend/src/database/migrations.registry.ts`](../backend/src/database/migrations.registry.ts:51)):
роли, демо-пользователи (`admin`/`employee1`/`employee2`), категории, 54 товара,
склады `MAIN/RES/SHOP`, остатки, 20+ операций.

Если пользователь развернул v1 и обновился до v2, миграция `009` переносит его данные,
а затем сидеры «доливают» демо-данные и перезаписывают существующие (upsert по
`username`/`name`): пароль пользователя `admin` заменяется на демо, добавляются
посторонние склады, товары, операции — данные пользователя повреждаются.

## Решение

1. **Разделить сидеры на две группы** ([`migrations.registry.ts`](../backend/src/database/migrations.registry.ts:1)):
   - `SYSTEM_SEEDERS` — обязательные (не тестовые) данные, применяются **всегда**
     идемпотентно:
     - новый `000-default-warehouse.ts` — гарантирует склад по умолчанию `MAIN`;
     - `001-roles.ts` — роли `admin`/`employee` (нужны RBAC-guard'ам).
   - `DEMO_SEEDERS` — демонстрационные данные, применяются **только на чистой БД**:
     - `002-users.ts`, `003-categories.ts`, `004-products.ts`,
       `005-warehouses.ts` (только `RES`/`SHOP`), `006-stocks.ts`, `007-operations.ts`.

2. **Детекция «чистой» БД** ([`run-migrations.ts`](../backend/src/database/run-migrations.ts:1)):
   - чистая БД = нет строк в пользовательских таблицах `users`, `categories`,
     `products`, `operations` (заполняются только данными пользователя);
   - `warehouses`/`roles` не используются как признак, т.к. заполняются миграцией
     `009` и системным сидером.
   - Чистая функция `isFreshDatabase(counts)` + `readSeedableDataCounts(sequelize)`
     для запроса агрегатов (последняя — тестируемо на интеграционном уровне).

3. **Изменение `runSeeders`**: сначала системные сидеры (всегда), затем — при
   `isFreshDatabase === true` — демо-сидеры; иначе лог «демо-данные пропущены».

4. **Рефакторинг `005-warehouses.ts`**: создание `MAIN` вынести в
   `000-default-warehouse.ts`, в `005` оставить только демо-склады `RES`/`SHOP`.
   Обновить `down`.

## Затрагиваемые файлы

- `backend/src/database/migrations.registry.ts` — группы `SYSTEM_SEEDERS`/`DEMO_SEEDERS`.
- `backend/src/database/run-migrations.ts` — детекция чистой БД, порядок сидеров.
- `backend/src/seeders/000-default-warehouse.ts` — новый системный сидер.
- `backend/src/seeders/005-warehouses.ts` — только демо-склады `RES`/`SHOP`.
- `backend/src/database/run-migrations.spec.ts` — unit-тесты `isFreshDatabase`.
- `backend/test/seeders.test.ts` — интеграционный тест (чистая БД vs непустая).
- `README.md`, `specs/v2/04-database.md`, `specs/v2/05-nfr.md` — документация.
- `WORKLOG.md`, `PROMPTS.md` — процесс.

## Критерии DoD (применимые)

- [BE] `pnpm --filter @warehouse/backend build|typecheck|lint` — зелёные.
- [BE] `pnpm --filter @warehouse/backend test:unit` — unit (в т.ч. новый `run-migrations.spec.ts`).
- [BE] `pnpm --filter @warehouse/backend test:integration` — интеграционный `seeders.test.ts` (нужна БД).
- [BE] `pnpm migration:verify` — без регрессий (нужна БД).
- [docs] README/specs актуализированы.
- [proc] `PROMPTS.md` и `WORKLOG.md` обновлены.

## Порядок шагов (с коммитом после каждого)

1. `PROMPTS.md` — промты задачи.
2. План (этот файл) — согласование.
3. `000-default-warehouse.ts` + рефакторинг `005-warehouses.ts`.
4. Группы сидеров в `migrations.registry.ts`.
5. Детекция чистой БД + порядок в `run-migrations.ts`.
6. Unit-тесты `isFreshDatabase`.
7. Интеграционный тест `seeders.test.ts`.
8. Документация (README/specs) + `WORKLOG.md`.
9. DoD-прогон.

## Открытые вопросы к согласованию

- Классификация **ролей** как «системных» (всегда ensure, идемпотентно) — обосновано
  тем, что роли требуются RBAC-guard'ам. Ок?
- Интеграционный тест использует отдельную временную БД `warehouse_seeders_test`
  (по образцу T7 `warehouse_migration_test`). Ок?
