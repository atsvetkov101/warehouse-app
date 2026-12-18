# DEFINITION_OF_DONE.md

Определение готовности (Definition of Done, DoD) для задач в репозитории «Склад».
Задача считается завершённой только когда выполнены **все применимые** пункты ниже.

- Источник правил: [`AGENTS.md`](../../AGENTS.md) (раздел «Definition of Done»),
  критерии продукта — [`specs/v2/05-nfr.md`](../v2/05-nfr.md) (раздел
  «Критерии готовности») и [`specs/05-nfr.md`](../05-nfr.md).
- Стиль кода: [`CODINGSTYLE.md`](./CODINGSTYLE.md).
- Обзор продукта и команды запуска: [`README.md`](../../README.md).

> DoD — это обязательный минимум, а не пожелание. Если пункт неприменим
> (например, документационная задача без кода) — это явно фиксируется в записи
> `WORKLOG.md`.

---

## Как определить применимые критерии

DoD — **единый** для репозитория, но не все пункты относятся к каждой задаче.
Применимость определяется **областью задачи** — тем, какие артефакты она меняет.
Каждый пункт чек-листа помечен маркером области (см. ниже).

**Алгоритм для агента:**

1. Определить область задачи: какие каталоги/файлы она затрагивает
   (`backend/`, `frontend/`, `docs/`, `docker-compose*`, `.github/`, процесс).
2. Из таблицы «Тип задачи → применимые разделы» взять обязательные разделы.
3. Пройти по пунктам этих разделов (плюс всегда — разделы «Общее» и «Рабочий процесс»).
4. Если задача затрагивает несколько областей — объединить наборы разделов.

### Маркеры области

| Маркер      | Область            | Что входит                                                                 |
| ----------- | ------------------ | -------------------------------------------------------------------------- |
| `[BE]`      | Backend            | `backend/**` (NestJS, Sequelize, миграции, сидеры, тесты `backend/test`)    |
| `[FE]`      | Frontend           | `frontend/**` (React, Vite, TanStack Query, Zustand, тесты)                 |
| `[BE+FE]`   | Оба пакета         | изменения контракта API или общие проверки по всему workspace              |
| `[docs]`    | Документация       | `*.md`, `specs/`, `docs/`, `tasks/`, `plans/`                              |
| `[infra]`   | Инфраструктура     | `docker-compose*.yml`, `Dockerfile`, `.github/`, `db/`, конфигурация env   |
| `[proc]`    | Рабочий процесс    | `PROMPTS.md`, `plans/`, `WORKLOG.md`                                       |

### Тип задачи → применимые разделы

| Тип задачи                         | Обязательные разделы                                                                 |
| ---------------------------------- | ------------------------------------------------------------------------------------ |
| Backend-изменение                  | Общее, 1 `[BE]`, 2 `[BE]`, 3 `[BE]`, 4, 5, 6, 9 `[proc]`                             |
| Frontend-изменение                 | Общее, 1 `[FE]`, 2 `[FE]`, 3 `[FE]`, 4, 6, 9 `[proc]`                                |
| Изменение контракта API (BE + FE)  | всё вышеперечисленное `[BE+FE]` + 4 (актуализация `frontend/src/types/api.ts`)       |
| Миграция / схема БД                | Общее, 1 `[BE]`, 2 `[BE]`, 3 `[BE]`, 4, **5**, 6, 9 `[proc]`                         |
| Инфраструктура / Docker / CI       | Общее, 4, 7, 9 `[proc]`                                                              |
| Документация (только `.md`)        | Общее, 6, 9 `[proc]` (разделы 1–3, 5, 7 применяются, только если менялся код/конфиг) |

> Разделы **«Общее»** (сборка/типы/линт по затронутым пакетам), **6** (документация)
> и **9** (рабочий процесс) применимы почти всегда — их набор сужается только
> в исключительных случаях.

---

## 1. Сборка и типы

- [ ] `[BE+FE]` `pnpm build` (backend + frontend) проходит **без ошибок и предупреждений**.
- [ ] `[BE]` только backend: `pnpm --filter @warehouse/backend build`.
- [ ] `[FE]` только frontend: `pnpm --filter @warehouse/frontend build`.
- [ ] `[BE+FE]` `pnpm typecheck` (`tsc --noEmit` для backend и frontend) — чисто;
      для одного пакета — `pnpm --filter @warehouse/{backend|frontend} typecheck`.
- [ ] `[BE+FE]` `strict: true` не ослаблен; нет `any`, нет `enum`, нет `as` для обхода типов
      (см. [`CODINGSTYLE.md`](./CODINGSTYLE.md), раздел 1).

## 2. Линт и форматирование

- [ ] `[BE+FE]` `pnpm lint` (ESLint backend + frontend) — без ошибок;
      для одного пакета — `pnpm --filter @warehouse/{backend|frontend} lint`.
- [ ] `[BE+FE]` `pnpm format:check` (Prettier) — без расхождений.
      Markdown, `*.yml`, `*.yaml` исключены через [`.prettierignore`](../../.prettierignore).
- [ ] `[BE+FE]` правки прошли pre-commit-хук (Husky + lint-staged) или `pnpm lint:staged`.

## 3. Тесты

- [ ] `[BE]` `pnpm --filter @warehouse/backend test:unit` — unit-тесты (`*.spec.ts`), БД не нужна.
- [ ] `[BE]` `pnpm --filter @warehouse/backend test:integration` — интеграционные тесты
      на реальном PostgreSQL (`docker compose up -d db`, тестовая БД `warehouse_test`).
- [ ] `[FE]` `pnpm --filter @warehouse/frontend test` — тесты фронтенда (jsdom, без БД).
- [ ] `[BE+FE]` `pnpm test` — всё вместе (unit + integration backend и тесты frontend) — зелёное.
- [ ] `[BE]` «Сложное место» покрыто автотестами (см. [`README.md`](../../README.md),
      раздел «Как проверить сложное место»):
  - [ ] конкурентная выдача последней единицы со склада (T3);
  - [ ] идемпотентность операций (T4);
  - [ ] сходимость остатка по складам с журналом (T1/T2);
  - [ ] атомарность и сохранение суммарного количества при `transfer` (T5/T6);
  - [ ] миграция v1→v2 без потери данных (T7).
- [ ] `[BE+FE]` `pnpm test:coverage` — высокий порог по core-модулям (operations, migration).
- [ ] `[BE+FE]` новое поведение закрыто тестами; имя теста описывает поведение и условие,
      а не имя метода (см. [`CODINGSTYLE.md`](./CODINGSTYLE.md), раздел 8).

## 4. Функциональность и развёртывание

- [ ] `[infra]` `docker compose up` поднимает всё (db + backend + frontend) в чистом окружении
      без ручной настройки.
- [ ] `[infra]` демо-данные загружены (роли, пользователи, склады, товары, остатки, операции),
      вход работает (см. демо-логины в [`README.md`](../../README.md)).
- [ ] `[infra]` данные переживают перезапуск (volume `pgdata`).
- [ ] `[BE]` Swagger на `/api/docs` отражает все endpoint'ы (включая `warehouses` и `transfer`).
- [ ] `[docs]` публичное поведение (endpoints, команды, сценарии проверки) описано в
      [`README.md`](../../README.md).

## 5. Миграция данных v1→v2 `[BE]`

- [ ] запуск v2 над существующей БД v1 применяет миграции `006`–`010`
      автоматически при старте backend, без потери каталога и журнала.
- [ ] `pnpm migration:verify` — зелёный: агрегаты v1 и v2 сверяются по инвариантам
      (количество `products`/`categories`/`operations`, множество `idempotency_key`,
      `Σ stocks.quantity` = `products.stock_count`, `stocks.initial_quantity` = `products.initial_stock`,
      все `operations.warehouse_id` заполнены).
- [ ] миграция идемпотентна (повторный запуск не создаёт дублей).

## 6. Документация `[docs]`

- [ ] публичное поведение отражено в [`README.md`](../../README.md).
- [ ] архитектурные изменения отражены в [`ARCHITECTURE.md`](../../ARCHITECTURE.md).
- [ ] спецификация (`specs/` или `specs/v2/`) согласована с реализацией; маркеры версий
      и ссылки между `specs/`, `tasks/`, `docs/versions.md` не противоречат друг другу.
- [ ] если изменилась конфигурация — обновлён [`README.md`](../../README.md)
      (правило из [`AGENTS.md`](../../AGENTS.md)).

## 7. CI `[infra]`

- [ ] GitHub Actions ([`.github/workflows/ci.yml`](../../.github/workflows/ci.yml))
      зелёный: `install --frozen-lockfile` → `format:check` → `lint` → `typecheck`
      → `build` → `test`.
- [ ] CI красный → merge запрещён.

## 8. Безопасность `[BE+FE+infra]`

- [ ] токены, ключи и машинозависимые пути не коммитятся; конфигурация — только через env.
- [ ] секреты и содержимое env-переменных не логируются.
- [ ] `[BE]` ролевые guard'ы соблюдены (запись каталога/складов и `restock` — только `admin`).

## 9. Рабочий процесс `[proc]`

- [ ] все промты по задаче записаны в [`PROMPTS.md`](../../PROMPTS.md)
      (последние — сверху).
- [ ] для задачи создан план в `plans/` (для md-правок мелкие действия — без отдельного плана).
- [ ] в [`WORKLOG.md`](../../WORKLOG.md) есть запись по **каждому** завершённому пункту плана.
- [ ] временные файлы (черновики, дампы, артефакты) — только в `temp/`, не коммитятся.

---

## Сводка команд проверки

| Проверка               | Все пакеты              | Только backend                              | Только frontend                              | Требует PostgreSQL |
| ---------------------- | ----------------------- | ------------------------------------------- | --------------------------------------------- | ------------------ |
| Сборка                 | `pnpm build`            | `pnpm --filter @warehouse/backend build`    | `pnpm --filter @warehouse/frontend build`     | нет                |
| Типы                   | `pnpm typecheck`        | `pnpm --filter @warehouse/backend typecheck`| `pnpm --filter @warehouse/frontend typecheck` | нет                |
| Линт                   | `pnpm lint`             | `pnpm --filter @warehouse/backend lint`     | `pnpm --filter @warehouse/frontend lint`      | нет                |
| Форматирование         | `pnpm format:check`     | —                                           | —                                             | нет                |
| Unit-тесты             | `pnpm test:unit`        | `pnpm --filter @warehouse/backend test:unit`| `pnpm --filter @warehouse/frontend test`      | нет                |
| Интеграционные тесты   | `pnpm test:integration` | `pnpm --filter @warehouse/backend test:integration` | —                                     | да                 |
| Все тесты              | `pnpm test`             | `pnpm --filter @warehouse/backend test`     | `pnpm --filter @warehouse/frontend test`      | да                 |
| Проверка миграции      | `pnpm migration:verify` | `pnpm --filter @warehouse/backend migration:verify` | —                                     | да                 |
| Покрытие               | `pnpm test:coverage`    | `pnpm --filter @warehouse/backend test:coverage` | `pnpm --filter @warehouse/frontend test:coverage` | нет            |

## Автоматизация

DoD проверяется автоматически в CI ([`.github/workflows/ci.yml`](../../.github/workflows/ci.yml))
на pull request и на push в `main`/`master`: формат, линт, типы, сборка и тесты
(интеграционные — на сервис-контейнере `postgres:16-alpine`). Локально тот же набор
прогоняется перед коммитом (pre-commit) и вручную командами из таблицы выше.
