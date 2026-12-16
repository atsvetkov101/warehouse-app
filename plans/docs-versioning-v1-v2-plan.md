# План: версионирование документов (пометка v1, подготовка v2)

## Задача

Пометить существующие документы как **v1**, чтобы отличать их от версии **v2**
(несколько складов + миграция данных v1→v2, см. [`docs/change-request-v2.md`](../docs/change-request-v2.md)),
не ломая существующие ссылки.

## Контекст

- [`README.md`](../README.md) уже содержит строку `версия v1`, но это единственное место
  фиксации версии; внутри документов версия не видна.
- Спецификация v1 — [`specs/PROJECT.md`](../specs/PROJECT.md) и
  [`specs/01-domain.md`](../specs/01-domain.md)…[`05-nfr.md`](../specs/05-nfr.md).
- `specs/README.md` **отсутствует**, хотя на него ссылаются [`README.md`](../README.md),
  [`WORKLOG.md`](../WORKLOG.md) и [`plans/TASK1-analytics-plan.md`](./TASK1-analytics-plan.md) —
  ссылка битая, её нужно восстановить.
- На `specs/*` ссылаются ~50 мест (`ARCHITECTURE.md`, `README.md`, `WORKLOG.md`,
  `PROMPTS.md`, `plans/*`, `tasks/*`) — поэтому выбран вариант **in-place**, без переноса каталога.
- Задание [`docs/project_fullstack_app-warehouse.md`](../docs/project_fullstack_app-warehouse.md)
  требует git-теги `v1`/`v2` — версионирование документации привязываем к релизным тегам.

## Решение (Вариант A)

Пометка **на месте** + единый реестр версий + отдельная папка под спецификацию v2:

1. Существующие `specs/*.md` остаются на своих путях и получают шапку-маркер версии v1.
2. Восстанавливается `specs/README.md` как оглавление спецификации v1.
3. Создаётся реестр версий `docs/versions.md` (таблица: версия → git-тег, дата, состав, статус).
4. Новая спецификация v2 пишется в `specs/v2/`, не смешиваясь с v1.
5. Входные документы (`docs/project_...`, `tasks/TASK*`) помечаются как **неверсионируемые**.
6. `WORKLOG.md` и `PROMPTS.md` — сквозные append-only логи, по версиям **не форкаются**.

### Схема

```
docs/versions.md  ──►  specs/ (спецификация v1)  ──►  код + git-тег v1
        │        ──►  specs/v2/ (спецификация v2) ──►  код + git-тег v2
        │        ──►  README.md / ARCHITECTURE.md (маркер версии)
        └◄──────────  docs/change-request-v2.md (источник требований v2)
```

## Шаги

1. Создать реестр версий [`docs/versions.md`](../docs/versions.md): таблица v1/v2, статусы,
   состав документов, ссылки на git-теги и change-request.
2. Восстановить [`specs/README.md`](../specs/README.md) — оглавление спецификации **v1**
   со ссылкой на реестр версий.
3. Добавить шапку-маркер `> **Версия спецификации: v1** …` в `specs/PROJECT.md` и
   `specs/01-domain.md`…`05-nfr.md`.
4. Пометить неверсионируемые входные документы:
   `docs/project_fullstack_app-warehouse.md` (задание) и `tasks/TASK1..4.md` (постановки).
5. Создать заготовку [`specs/v2/README.md`](../specs/v2/README.md) под будущую спецификацию v2.
6. Обновить [`README.md`](../README.md): маркер версии v1 + ссылки на `docs/versions.md` и
   `docs/change-request-v2.md`.
7. Обновить [`ARCHITECTURE.md`](../ARCHITECTURE.md): маркер версии v1 + ссылка на реестр версий.
8. Зафиксировать промт в [`PROMPTS.md`](../PROMPTS.md) и запись в [`WORKLOG.md`](../WORKLOG.md).

## Проверка (Definition of Done)

- У каждого документа v1 в шапке явно указана версия и статус.
- `specs/README.md` существует, ссылки на `specs/*` в README/ARCHITECTURE валидны.
- Есть единая точка входа — `docs/versions.md` (реестр версий).
- Нет противоречий: `specs/` = v1, `specs/v2/` = заготовка v2, `change-request-v2.md` = требования v2.
- `pnpm format:check` зелёный (Markdown исключён из Prettier через `.prettierignore`).
- В `WORKLOG.md` есть запись; промт — в `PROMPTS.md`.
