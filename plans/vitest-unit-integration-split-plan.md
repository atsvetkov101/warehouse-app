# План: разделение unit- и integration-тестов backend (Vitest projects)

## Проблема

В `backend/vitest.config.ts` `globalSetup: ['./test/global-setup.ts']` и
`setupFiles: ['./test/setup-env.ts']` применяются ко **всем** тестам. `globalSetup`
подключается к PostgreSQL и применяет миграции. Поэтому:

- запуск чистого unit-теста (`src/**/*.spec.ts`) без поднятой БД падает с
  `SequelizeConnectionRefusedError`, а Vitest выводит вводящее в заблуждение
  `No test files found`;
- нельзя прогнать быстрые unit-тесты отдельно от интеграционных.

## Решение

Разделить конфигурацию на два проекта Vitest (фича `test.projects`, Vitest 3.2+):

| Проект        | `include`           | БД  | Особенности                                                     |
| ------------- | ------------------- | --- | --------------------------------------------------------------- |
| `unit`        | `src/**/*.spec.ts`  | нет | `environment: node`, без `globalSetup`/`setupFiles`             |
| `integration` | `test/**/*.test.ts` | да  | `globalSetup`, `setupFiles`, `fileParallelism: false`, таймауты |

Плагин `unplugin-swc` (metadata декораторов NestJS) задаётся один раз на корневом
уровне, проекты наследуют его через `extends: true`.

## Шаги

1. Переписать `backend/vitest.config.ts` на `test.projects` (unit + integration).
2. Добавить скрипты:
   - `backend/package.json`: `test:unit`, `test:integration`;
   - корневой `package.json`: `test:unit` (backend unit + frontend), `test:integration`.
3. Обновить `README.md` (таблица команд + пояснение про БД).
4. Записи в `WORKLOG.md` и `PROMPTS.md`.

## Проверка

1. БД **остановлена** → `pnpm --filter @warehouse/backend test:unit` — зелёный.
2. БД **запущена** → `pnpm --filter @warehouse/backend test:integration` — прогоняются
   только `test/**/*.test.ts`, зелёный.
3. `pnpm --filter @warehouse/backend test` (оба проекта) — работает как раньше.

## DoD

- `pnpm build` без ошибок; `test:unit` проходит без БД; `test:integration` проходит с БД.
- Публичное поведение (команды) описано в `README.md`.
- Записи в `WORKLOG.md` и `PROMPTS.md`.
