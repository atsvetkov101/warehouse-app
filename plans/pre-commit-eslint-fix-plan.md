# План: git pre-commit hook с вызовом eslint --fix

## Цель

Добавить локальный git-хук `pre-commit`, который автоматически прогоняет `eslint --fix`
по изменённым (staged) файлам backend и frontend и **повторно индексирует** исправленные
файлы, чтобы автоисправления попадали в тот же коммит. Это сокращает «красные» прогоны
CI (шаг Lint в [`.github/workflows/ci.yml`](../.github/workflows/ci.yml)).

## Контекст

- Монорепозиторий pnpm: `backend/` (`@warehouse/backend`) и `frontend/` (`@warehouse/frontend`),
  у каждого свой `eslint.config.js`.
- Скрипты `lint` / `lint:fix` в корневом [`package.json`](../package.json) проксируют ESLint
  в оба пакета.
- CI уже прогоняет `format:check → lint → typecheck → build → test`.
- Требование пользователя: на `pre-commit` повесить вызов `eslint --fix`.

## Выбранный подход

**Husky v9 + lint-staged.**

- Husky ставит git-хуки через `prepare`-скрипт (срабатывает на `pnpm install`) — хук
  появляется у каждого разработчика автоматически, отдельная настройка не нужна.
- lint-staged запускает `eslint --fix` только по staged-файлам и **сам повторно индексирует**
  внесённые исправления — это решает проблему «файлы обновились, но в коммит не попали».
- Для корректного разрешения per-package `eslint.config.js` команда запускается через
  `pnpm --filter <pkg> exec eslint --fix <files>`, где `<files>` — пути относительно пакета.

## Шаги

1. Зафиксировать промт в `PROMPTS.md`.
2. Добавить devDependencies `husky`, `lint-staged` (root) и скрипт `prepare: husky`.
3. Создать `lint-staged.config.js` (root) с правилами для backend/frontend.
4. Создать `.husky/pre-commit` → `pnpm exec lint-staged`.
5. `pnpm install` (запуск `prepare` → `core.hooksPath=.husky/_`).
6. Проверить хук: staged-файл с автофиксимой ошибкой → коммит → файл исправлен и в индексе.
7. Обновить `README.md` (раздел про команды/хук) и `WORKLOG.md`.
8. Прогнать DoD: `format:check`, `lint`, `typecheck`, `build`, `test`.

## Затрагиваемые файлы

- `package.json` (root) — devDeps, `prepare`, при желании скрипт `lint:staged`.
- `lint-staged.config.js` (root, новый).
- `.husky/pre-commit` (новый).
- `pnpm-lock.yaml` (обновляется автоматически).
- `README.md`, `WORKLOG.md`, `PROMPTS.md` (документация).

## Критерии DoD

- `pnpm install` создаёт рабочий хук (`.husky/_/pre-commit` → `core.hooksPath`).
- На staged-файле с автофиксимой ошибкой `eslint --fix` срабатывает, файл изменён и
  повторно застейджен; коммит проходит.
- Ошибки, которые ESLint не может автоисправить, блокируют коммит.
- `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test` — зелёные.
- Обновлены `README.md` и `WORKLOG.md`.

## Вне scope

- Prettier в хуке (по запросу — только `eslint --fix`).
- Хук `pre-push` (typecheck/tests) — опционально на будущее.
- commitlint — не требуется.
