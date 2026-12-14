# План: GitHub Actions CI (линтер + тесты)

## Задача

Добавить workflow GitHub Actions, который запускает линтер и тесты.

## Контекст

- Корневой `package.json` — pnpm-workspace (backend + frontend), проксирующие
  команды `lint`, `typecheck`, `build`, `test`, `format:check`.
- Требование `README.md`: «GitHub Actions запускает линтер и тесты».
- [`specs/05-nfr.md`](../specs/05-nfr.md) — раздел **CI (GitHub Actions)**:
  на PR и push в основную ветку запускаются `pnpm install`, `pnpm format:check`,
  `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test`; для интеграционных
  тестов поднимается сервис PostgreSQL (GitHub Actions service container).
- Интеграционные тесты backend (`test/**/*.test.ts`) требуют PostgreSQL и
  используют тестовую БД `warehouse_test` (`DATABASE_URL_TEST`, см.
  `backend/test/setup-env.ts` и `backend/test/global-setup.ts` — миграции
  применяются в global setup).
- Локально: Node.js 24, pnpm 12 (lockfile v9.0). В Docker-образах — `node:24-alpine`.

## Шаги

1. Создать `.github/workflows/ci.yml`:
   - триггеры: `push` в `main`/`master`, `pull_request`;
   - job `ci` на `ubuntu-latest`;
   - сервис `postgres:16-alpine` с healthcheck и БД `warehouse_test`;
   - шаги: `checkout` → `setup pnpm` (12) → `setup node` (24, cache pnpm) →
     `pnpm install --frozen-lockfile` → `format:check` → `lint` → `typecheck` →
     `build` → `test` (с env `DATABASE_URL_TEST`, `JWT_*`);
   - переменные окружения для интеграционных тестов.
2. Проверить команды локально (`format:check`, `lint`, `typecheck`) — убедиться,
   что CI-шаги зелёные на текущем коде.
3. Обновить `README.md` — раздел про CI (что запускается, где смотреть).
4. Добавить запись в `WORKLOG.md`; промт — в `PROMPTS.md`.

## Проверка (Definition of Done)

- Workflow валиден (корректный YAML, `actionlint`-совместимая структура).
- Локально зелёные `pnpm format:check`, `pnpm lint`, `pnpm typecheck`;
  интеграционные тесты опираются на сервис PostgreSQL в CI.
- README описывает публичное поведение CI; WORKLOG содержит запись.
