# TASK13 — сравнение структуры и данных БД при переходе v1 → v2 (план)

Источник: [`tasks/TASK13-compare-v1-v2.md`](../tasks/TASK13-compare-v1-v2.md:1)

## Цель

Проверить «в бою» (docker compose, на данных, введённых вручную через фронтенд), что переход
v1 → v2 меняет **структуру** БД предсказуемо (добавляются склады, остатки по складам,
`warehouse_id` в операциях) и **данные** переносятся без потерь (каталог, журнал, остатки
на склад по умолчанию). Артефакты — детерминированные Markdown-дампы структуры и данных,
снятые скриптами `db:structure` / `db:data` **до** (v1) и **после** (v2) обновления.

## Контекст (изучено)

- [`docker-compose.yml.v1`](../docker-compose.yml.v1:1) — образы `atsvetkov2020/warehouse-backend:v1`,
  `atsvetkov2020/warehouse-frontend:v1`.
- [`docker-compose.yml.v2`](../docker-compose.yml.v2:1) — образы `...:v2`.
- [`docker-compose.yml`](../docker-compose.yml:1) — локальная сборка (build), в сценарии не используется.
- Все compose-файлы используют **один** volume `pgdata` и одно имя проекта (`warehouse-app`),
  поэтому данные БД сохраняются между остановкой v1 и стартом v2 — это и есть предмет проверки.
- Скрипты: `pnpm db:structure -- <файл>`, `pnpm db:data -- <файл>`
  ([`get-structure.ts`](../backend/src/database/get-structure.ts:1), [`get-data.ts`](../backend/src/database/get-data.ts:1)),
  подключение по `DATABASE_URL` (по умолчанию `postgres://postgres:postgres@localhost:5432/warehouse`).
  Путь к файлу — относительно `backend/` (там запускается `ts-node`), поэтому для repo-root
  `temp/` указываем `../temp/<файл>`.
- Артефакты кладём в `temp/` (в `.gitignore`, не коммитим — [AGENTS.md](../AGENTS.md:25)).

## Шаги

### Шаг 0. Чистое окружение
- `docker compose -f docker-compose.yml.v1 down -v` (удалить контейнеры **и** volume `pgdata`).
- При необходимости — `docker compose -f docker-compose.yml.v2 down -v`, чтобы не осталось чужих томов.

### Шаг 1. Поднять v1
- `docker compose -f docker-compose.yml.v1 up -d` (образы тянем `--pull always` при необходимости).
- Дождаться `healthy` у `db`, старта backend (миграции `001`–`005`, сидеры v1) и frontend.
- Проверка: frontend `http://localhost:8080`, backend `http://localhost:3000/api/docs`.

### Шаг 2. Ввести данные вручную через фронтенд — ОБРАТИТЬСЯ К ПОЛЬЗОВАТЕЛЮ
- Пользователь входит (`admin` / `admin123`) и вносит изменения (например: новая категория,
  новые товары, операции `issue`/`return`/`restock`) — «боевые» данные v1.
- Ждём подтверждения пользователя, что данные внесены.

### Шаг 3. Снять дампы v1
- `pnpm db:structure -- ../temp/v1-db-structure.md`
- `pnpm db:data -- ../temp/v1-db-data.md`

### Шаг 4. Остановить v1 (данные сохранить)
- `docker compose -f docker-compose.yml.v1 down` — **без** `-v`, том `pgdata` остаётся.

### Шаг 5. Поднять v2
- `docker compose -f docker-compose.yml.v2 up -d`.
- Дождаться применения миграций `006`–`010` (миграция данных v1→v2 идемпотентна, выполняется
  при старте backend).

### Шаг 6. Снять дампы v2
- `pnpm db:structure -- ../temp/v2-db-structure.md`
- `pnpm db:data -- ../temp/v2-db-data.md`

### Шаг 7. Сравнить — ОБРАТИТЬСЯ К ПОЛЬЗОВАТЕЛЮ
- Сравнить структуру (`v1-db-structure.md` vs `v2-db-structure.md`) и данные
  (`v1-db-data.md` vs `v2-db-data.md`).
- Оформить отчёт [`results/compare-v1-v2.md`](../results/compare-v1-v2.md:1) с выводами по
  структуре и данным. Финальная сверка — с участием пользователя.

## Затрагиваемые файлы

- [`PROMPTS.md`](../PROMPTS.md:1) — запись промтов и решения (сделано на шаге 0 регламента).
- `plans/TASK13-compare-v1-v2-plan.md` — этот план.
- [`WORKLOG.md`](../WORKLOG.md:1) — журнал по завершённым пунктам.
- `temp/v1-db-structure.md`, `temp/v1-db-data.md`, `temp/v2-db-structure.md`, `temp/v2-db-data.md`
  — артефакты дампов (не коммитятся).
- `results/compare-v1-v2.md` — отчёт о сравнении (коммитится).
- Возможно [`README.md`](../README.md:1) — при необходимости уточнить раздел про сравнение.
- Код/миграции **не меняются** (задача проверочная).

## Definition of Done

- Сняты дампы структуры и данных для v1 и v2 (`temp/v1-*.md`, `temp/v2-*.md`).
- Структура v2 ⊇ v1: появились таблицы `warehouses`/`stocks`, колонка `operations.warehouse_id`,
  ограничения/индексы v2; структура v1-таблиц, не затронутых v2, не «поехала».
- Данные не потеряны: число `products`/`categories`/`operations` v2 ≥ v1; журнал (`operations`)
  и каталог сохранены; остатки v1 отражены на складе по умолчанию (`MAIN`).
- Отчёт о сравнении оформлен в `results/compare-v1-v2.md`.
- Результаты сравнения зафиксированы в `WORKLOG.md`; в `PROMPTS.md` дописан блок «Решение».
- Прогнаны проверки регламента (`pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm build`,
  `pnpm test`) — все зелёные (код не менялся, ожидаемо без регрессий).

## Решения по открытым вопросам (утверждено)

1. **Артефакты дампов** — `temp/` (не коммитим): `temp/v1-*.md`, `temp/v2-*.md`.
2. **Объём ручных данных v1** — «побогаче»: несколько категорий, товаров и операций
   (`issue`/`return`/`restock`).
3. **Отчёт о сравнении** — отдельный файл `results/compare-v1-v2.md` (коммитится), плюс запись
   в `WORKLOG.md`.
4. **Docker-команды (шаги 0,1,4,5)** выполняет агент; пользователь — ввод данных через фронтенд
   (шаг 2) и финальная сверка (шаг 7).
