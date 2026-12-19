# PROMPTS.md

Файл с промтами, данными агенту в ходе работы. Последние промты — сверху.

---

## 2026-12-19 — Задача: TASK14 — баг дашборда после миграции v1 → v2

**Промт 1:**

> начинаем работать над задачей \tasks\TASK14-bug-dashboard1.md

**План:** [plans/TASK14-bug-dashboard1-plan.md](./plans/TASK14-bug-dashboard1-plan.md)

**Промт 2:**

> Утверждаю: карточки «Сумма остатков» и «Нет в наличии» должны учитывать активный склад (backend summary + frontend + тесты); outOfStock — только активные товары (как в v1). Приступай к реализации.

**Решение:** причина — `GET /api/dashboard/summary` игнорировал активный склад:
`totalStockUnits` и `outOfStock` считались по всем складам, тогда как «Топ выдачи»/«Лента
активности» — с разрезом по складу. При обновлении v1→v2 с сохранением данных цифры совпадают
(проверено на живом стенде: v2 `2255`/`4` = v1), расхождение проявляется при нескольких складах.
Что сделано: `summary()` принимает `warehouseId` (`SummaryQueryDto`) и считает
`totalStockUnits`/`outOfStock` по выбранному складу (без него — по всем); `outOfStock` — только
активные товары (как в v1); frontend прокидывает активный склад (`dashboardApi.summary`,
`useDashboardSummary`, ключ кэша). Проверено: `format:check`, `lint`, `typecheck`, `build`,
`pnpm test` (backend 101, включая новый кейс `dashboard.test.ts` на два склада; frontend 15) —
зелёные. Обновлены `specs/v2/02-api.md`, `README.md`, `WORKLOG.md`.


## 2026-12-19 — Задача: TASK13 — сравнение БД при переходе v1 → v2

**Промт 1:**

> начинаем работать над задачей tasks\TASK13-compare-v1-v2.md

**План:** [plans/TASK13-compare-v1-v2-plan.md](./plans/TASK13-compare-v1-v2-plan.md)

**Промт 2:**

> Утверждаю план с изменениями — опишу их в ответе.

**Промт 3:**

> Изменения только по открытым вопросам: артефакты — temp/, отчёт — results/compare-v1-v2.md, данные v1 «побогаче», docker-команды выполняешь ты.

**Решение:** цель — проверить переход v1 → v2 на «боевых» данных из docker compose. Выполнено:
чистое окружение (`down -v`); поднят v1 (`atsvetkov2020/warehouse-backend:v1`/`warehouse-frontend:v1`),
пользователь внёс данные через фронтенд; сняты дампы v1 (`db:structure`/`db:data`); v1 остановлен
без удаления тома; поднят v2 (`...:v2`) — миграции `006`–`010` применены при старте, демо-сидеры
пропущены; сняты дампы v2; сравнение. Итог: структура 6 → 9 таблиц (добавлены `warehouses`,
`stocks`, `SequelizeData`; `products` без `stock_count`/`initial_stock`; `operations` с
`warehouse_id`/`target_warehouse_id`), данные не потеряны (103 → 165 строк; каталог/журнал/
пользователи сохранены, остатки v1 сходятся на складе `MAIN`). Отчёт — `results/compare-v1-v2.md`,
копии дампов — `results/dumps/`. Проверено: сверка всех инвариантов по дампам, логи миграции v2.

---

## 2026-12-19 — Задача: TASK12 — скрипты сохранения структуры и данных БД

**Промт 1:**

> начинаем работать над задачей \tasks\TASK12-scripts-for-db.md

**План:** [plans/TASK12-scripts-for-db-plan.md](./plans/TASK12-scripts-for-db-plan.md)

**Промт 2:**

> на Открытые вопросы ответил. скорректируй план

**Промт 3:**

> приступай в реализации

**Решение:** добавлены скрипты `get-structure` и `get-data` — выгружают структуру и данные
БД `warehouse` (PostgreSQL) в детерминированные Markdown-файлы; имя выходного файла
передаётся аргументом. Реализация: [`db-dump.ts`](./backend/src/database/db-dump.ts:1)
(чтение `information_schema`/`pg_constraint`/`pg_indexes` + рендеринг),
[`connection.ts`](./backend/src/database/connection.ts:1), CLI
[`get-structure.ts`](./backend/src/database/get-structure.ts:1) /
[`get-data.ts`](./backend/src/database/get-data.ts:1). Дампятся все таблицы схемы `public`
(включая служебные `SequelizeMeta`/`SequelizeData`); сортировка таблиц, колонок,
ограничений, индексов и строк (по PK, иначе по всем колонкам) — детерминированная.
Команды `pnpm db:structure` / `pnpm db:data`. Проверено: `typecheck`, `lint`, `format:check`,
`build`, unit-тесты (36, включая `db-dump.spec.ts`), интеграционные (64), ручной прогон на БД —
повторный запуск даёт идентичные файлы (`fc /b` — различий нет).

---

## 2026-12-19 — Задача: always-on применение скилла warehouse-task-workflow

**Промт 1:**

> ты работал над задачами, но скил не использовал
> .roo\skills-code\warehouse-task-workflow\SKILL.md
> когда я показал где находится скил, то стал его использовать.
> объясни, как настроить так, чтобы этот скилл всегда был в твоем фокусе

**Промт 2:**

> что должно быть в .roo/rules-code/warehouse-task-workflow.md ?

**Промт 3:**

> что не доделали? нужна запись AGENTS.md

**Решение:** скиллы в агенте работают по запросу (pull-based) — проектный скилл не попал в блок
доступных скиллов, поэтому не применялся. Чтобы скилл всегда был в фокусе: создано always-on
правило [`.roo/rules-code/warehouse-task-workflow.md`](./.roo/rules-code/warehouse-task-workflow.md)
(инжектится в системный промпт на каждом ходе и направляет к
[`SKILL.md`](./.roo/skills-code/warehouse-task-workflow/SKILL.md)) и добавлен указатель в
[`AGENTS.md`](./AGENTS.md) (раздел «Процесс работы над задачей»). Осталось: перезагрузить окно
VS Code и убедиться, что скилл виден в списке доступных скиллов.

---

## 2026-12-18 — Задача: TASK11 — сидеры v2 повреждают БД пользователя

**Промт 1:**

> начинаем работать над задачей TASK11-BUG-seeders-v2-corrupt-user-db.md

**Промт 2:**

> сейчас используешь какой-то скил ?

**Промт 3:**

> тебе доступен скил ? .roo\skills-code\warehouse-task-workflow\SKILL.md

**Решение:** сидеры разделены на группы `SYSTEM_SEEDERS` (склад по умолчанию `MAIN`,
роли — применяются всегда, идемпотентно) и `DEMO_SEEDERS` (пользователи, категории, товары,
склады `RES`/`SHOP`, остатки, операции — только на «чистой» БД). Раннер
[`run-migrations.ts`](./backend/src/database/run-migrations.ts) определяет «чистую» БД
(`isFreshDatabase` по пустым `users`/`categories`/`products`/`operations`) и пропускает
демо-сидеры на БД с данными пользователя. Добавлен системный сидер
`000-default-warehouse.ts`; `001-roles.ts` переведён на `ON CONFLICT DO NOTHING`
(существующие данные не перезаписываются). Проверено: backend `typecheck`, `lint`, `build`,
`test:unit` (30, включая `run-migrations.spec.ts`), `test:integration` (64, включая новый
`seeders.test.ts`), `migration:verify`. `format:check` локально падает из-за CRLF
(`core.autocrlf=true`, см. запись выше) — LF-нормализованные версии изменённых файлов
проходят Prettier.

---

## 2026-12-18 — Задача: исправить нарушение форматирования в run-migrations.ts

**Промт 1:**

> исправь нарушение форматирования
> Файл и строка: backend/src/database/run-migrations.ts:65

Решение: вызов `new SequelizeStorage({...})` в [`runSeeders`](./backend/src/database/run-migrations.ts)
приведён к формату Prettier — опции вынесены на отдельные строки, убран хвостовой пробел.
Проверено: `prettier.check` (LF) = true, `lint` и `typecheck` зелёные.

---

## 2026-12-18 — Задача: исправление CRLF (`core.autocrlf=true`) и Prettier

**Промт 1:**

> как можно исправить проблему с core.autocrlf=true

Решение: добавлен корневой [`.gitattributes`](./.gitattributes) с правилом `* text=auto eol=lf`.
Оно переопределяет системный `core.autocrlf=true`, из-за которого рабочая копия на Windows
выгружалась с CRLF (индекс при этом LF), и локально падал `pnpm format:check`
(Prettier по умолчанию `endOfLine: lf`), тогда как в CI (Linux) всё зелёное.
Осталось разово перезаписать рабочую копию (`git rm --cached -r . && git reset --hard`)
и закоммитить `.gitattributes`.

---

## 2026-12-18 — Задача: диагностика `logging: true` в SequelizeModule

**Промт 1:**

> устанавливаю logging: true для SequelizeModule в app.module.ts ,но SQL statement не логируется

Решение: опция `logging: true` в `backend/src/app.module.ts` корректна — эмпирически
проверено, что в `sequelize-typescript` она резолвится в `console.log` (более того, по
умолчанию SQL и так логируется). Причина отсутствия логов — запускается не тот код:
`pnpm start` выполняет собранный `backend/dist/main.js`, а `docker compose up` использует
предсобранный образ `atsvetkov2020/warehouse-backend:v2`. Нужно пересобрать и перезапустить
(`pnpm build` + `pnpm start` / `pnpm dev`, либо `docker compose -f docker-compose.yml.with-build
up --build backend`).

---

## 2026-12-18 — Задача: форматирование REPORT.md

**Промт 1:**

> посмотри REPORT.md и поправь форматирование. никакой текст не правь

Решение: в `REPORT.md` исправлено только markdown-форматирование без изменения текста — нумерованные разделы 1–5 оформлены единым упорядоченным списком, подпункты `2.1`–`2.5` и `3.1`–`3.2` вложены под соответствующие родительские пункты, а абзац-продолжение к п. 2.3 присоединён к нему отступом.

---

## 2026-12-18 — Задача: ревью TASK6-backend-v2 (QA & Spec Compliance)

**Промт 1:**

/review-task @/tasks/TASK6-backend-v2.md @/docs/ai/DEFINITION_OF_DONE.md
Дополнение в конце сообщения: «Изменения смотри относительно коммита 7c714bb только в директории бэкенда (git diff <ХЕШ_V1>..HEAD -- backend/). Игнорируй изменения фронтенда».

> Command 'review-task' (see below for command content) 'tasks/TASK6-backend-v2.md' 'docs/ai/DEFINITION_OF_DONE.md'
> Дополнение в конце сообщения: «Изменения смотри относительно коммита 7c714bb только в директории бэкенда (git diff <ХЕШ_V1>..HEAD -- backend/). Игнорируй изменения фронтенда».

**Промт 2:**

> сохрани результат в файл results/review-TASK6-backend-v2.md

**Промт 3:**

> запиши этот промп про ревью в PROMPTS.md

Решение: проведён аудит изменений `backend/` относительно `7c714bb` по `specs/v2/` и
`docs/ai/DEFINITION_OF_DONE.md`. Вердикт — **APPROVED**: все методы реализованы,
миграция v1→v2 идемпотентна, «сложное место» покрыто T1–T7. Прогнаны
build / typecheck / lint / unit (25) / integration (58) / migration:verify (9) — зелёные.
Отчёт: `results/review-TASK6-backend-v2.md`. Замечания: отсутствуют `coverage.thresholds`
в `backend/vitest.config.ts`; `outOfStock` учитывает только активные товары; локальный
`pnpm format:check` падает из-за CRLF (`core.autocrlf=true`), LF-контент проходит Prettier.

---

## 2026-12-17 — Задача: вынести DoD из AGENTS.md в отдельный файл

**Промт 1:**

> замени в AGENTS.md раздел DoD на ссылку на файл \docs\ai\DEFINITION_OF_DONE.md

Решение: раздел «## Definition of Done» в `AGENTS.md` заменён на ссылку
[`docs/ai/DEFINITION_OF_DONE.md`](./docs/ai/DEFINITION_OF_DONE.md) с пояснением, что
критерии разбиты по областям (backend/frontend/docs/infra). Прежний краткий список
(сборка, тесты, README, WORKLOG) уже полностью покрыт новым файлом DoD.

---

## 2026-12-17 — Задача: заполнить docs/ai/DEFINITION_OF_DONE.md

**Промт 1:**

> задача заполнить файл \docs\ai\DEFINITION_OF_DONE.md

**Промт 2:**

> как агент поймет какие критерии для задачи на Бэк и какие критерии для задачи на Фронт ?

Решение (Промт 2): в `docs/ai/DEFINITION_OF_DONE.md` добавлен раздел «Как определить
применимые критерии» — маркеры области (`[BE]`, `[FE]`, `[BE+FE]`, `[docs]`, `[infra]`,
`[proc]`), таблица «Тип задачи → применимые разделы» и алгоритм выбора для агента.
Каждый пункт чек-листа помечен маркером области; в сводной таблице команд добавлены
колонки «Только backend» / «Только frontend» с командами через `pnpm --filter`.

Решение (Промт 1): файл `docs/ai/DEFINITION_OF_DONE.md` (был пустым) заполнен консолидированным
Definition of Done проекта «Склад»: разделы «Сборка и типы», «Линт и форматирование»,
«Тесты», «Функциональность и развёртывание», «Миграция данных v1→v2», «Документация»,
«CI», «Безопасность», «Рабочий процесс», сводная таблица команд проверки и раздел об
автоматизации. Источники: `AGENTS.md` (раздел «Definition of Done»),
`specs/v2/05-nfr.md`, `specs/05-nfr.md`, реальные команды из `package.json` и CI
`.github/workflows/ci.yml`.

---

## 2026-12-17 — Задача: реструктуризация плана TASK8 (проверка миграции v1→v2)

**Промт 1:**

> из файла plans\TASK8-migration-verify-v2-plan.md выбери все заголовки и напиши здесь

**Промт 2:**

> проанализируй критически "Ключевые решения" и "Шаги"

**Промт 3:**

> Логично-ли переделать раздел "Ключевые решения" на "Как будем проверять"

**Промт 4:**

> вместо пункта "Ключевые решения" создай два пункта "Подход к проверке" и "Принятые решения/ограничения". "Подход к проверке" должен быть лаконичным без излишних деталей.

**Промт 5:**

> верни последние изменения, в файл TASK8-migration-verify-v2-plan.md

Решение: раздел «Ключевые решения» в `plans/TASK8-migration-verify-v2-plan.md` заменён на два:
«Подход к проверке» (лаконичное описание сценария и команды `pnpm migration:verify`) и
«Принятые решения/ограничения» (модуль сверки, воспроизведение v1 через `upTo`, форма теста,
негативные кейсы, идемпотентность + ограничения по PostgreSQL/правам/последовательному запуску).

---

## 2026-12-16 — Задача: коммит изменений v2 (Docker-теги и compose)

**Промт 1:**

> выполни коммит

Решение: зафиксированы изменения инфраструктуры v2 — образы backend/frontend переведены на тег
`:v2` в `docker-compose.yml`, локальные образы переименованы в `warehouse-*-v2` в
`docker-compose.yml.with-build`, добавлен `docker-compose-no-build.yml`, в `specs/v2/PROJECT.md`
добавлена секция «Docker-образы».

---

## 2026-12-16 — Задача: секция «Docker-образы» в specs/v2/PROJECT.md

**Промт 1:**

> добавь в файл specs\v2\PROJECT.md секцию "Docker-образы" по аналогии с specs\PROJECT.md

Решение: в `specs/v2/PROJECT.md` добавлена секция «Docker-образы» по аналогии с
`specs/PROJECT.md` — создание образов через `docker-compose.yml.with-build`, пометка тегов
(`warehouse-backend-v2`/`warehouse-frontend-v2` → `atsvetkov2020/warehouse-*:latest`) и
публикация на docker.io.

---

## 2026-12-16 — Задача: TASK9 — документация и инфраструктура v2

**Промт 1:**

> реализуй tasks\TASK9-docs-docker-v2.md

Решение: документация и инфраструктура приведены к версии v2 (несколько складов).
README и ARCHITECTURE обновлены (маркер v2, модель данных Warehouse/Stock/transfer, потоки
перемещения и миграции, как проверить «сложное место» и миграцию, структура проекта),
`docs/versions.md` переводит v2 в статус «✅ релиз» с тегом `v2`, статусные маркеры
согласованы в `specs/v2/*` и `specs/*`, `docker-compose` дополнен комментариями о миграции
v1→v2 при старте backend. План — `plans/TASK9-docs-docker-v2-plan.md`.

---

## 2026-12-16 — Задача: TASK8 — проверка миграции v1→v2

**Промт 1:**

> реализуй задачу tasks\TASK8-migration-verify-v2.md

Решение: реализован механизм проверки миграции данных v1→v2. Модуль
`backend/src/database/migration-verify.ts` (захват снапшота агрегатов v1, сверка инвариантов,
сериализация снапшота), раннер миграций получил параметр `upTo` для воспроизведения схемы v1,
интеграционный тест `backend/test/migration-verify.test.ts` прогоняет сценарий
v1 → снапшот → v2 (авто-миграция) → сверка на реальных данных в отдельной БД и падает при
искусственном расхождении. Команда — `pnpm migration:verify`. План —
`plans/TASK8-migration-verify-v2-plan.md`.

---

## 2026-12-16 — Задача: TASK7 — фронтенд v2 (несколько складов)

**Промт 1:**

> реализуй tasks\TASK7-frontend-v2.md

Решение: на фронтенде реализованы экраны для нескольких складов по `specs/v2/03-frontend.md`.
Глобальный селектор активного склада (Zustand-стор), остатки по складам в карточке товара,
форма перемещения (`transfer`), страница управления складами (admin), обновлённые каталог,
журнал и дашборд с разрезом по складу. Идемпотентность и защита от двойного клика сохранены.
План — `plans/TASK7-frontend-v2-plan.md`.

---

## 2026-12-16 — Задача: TASK6 — бэкенд v2 (несколько складов)

**Промт 1:**

> реализуй задачу tasks\TASK6-backend-v2.md

Решение: реализована поддержка нескольких складов на бэкенде по `specs/v2/`.
Новые сущности `Warehouse`/`Stock`, остаток вынесен из `products` в `stocks`,
`operations` получили `warehouse_id`/`target_warehouse_id` и тип `transfer`.
Миграции `006`–`010` (включая миграцию данных v1→v2) применяются при старте
идемпотентно. API: CRUD складов, остатки по складу, операции с контекстом склада и
`POST /operations/transfer`, дашборд с разрезом по складам. «Сложное место»
(конкурентная выдача со склада, идемпотентность, сходимость по складам, атомарность
перемещения) покрыто интеграционными тестами T1–T6. План — `plans/TASK6-backend-v2-plan.md`.

---

## 2026-12-16 — Задача: TASK5 — аналитическая проработка v2 (спецификация)

**Промт 1:**

> начинай работать над задачей tasks\TASK5-analytics-v2.md

**Промт 2 (ответ на уточнение по декомпозиции):**

> Рамки подтверждаю. 4 задачи: TASK6 backend-v2 (схема БД, миграция v1→v2, API складов
> и перемещения, сложное место), TASK7 frontend-v2 (выбор склада, остатки по складам,
> форма перемещения), TASK8 migration-verify-v2 (проверка миграции v1→v2 + сценарий
> развёртывания), TASK9 docs-docker-v2 (README, ARCHITECTURE, docker-compose, versions).

**Промт 3 (утверждение плана):**

> Утверждаю план — переходи к реализации в режиме Code.

Решение: сформирована спецификация v2 в `specs/v2/` (PROJECT + 01-domain + 02-api +
03-frontend + 04-database + 05-nfr) — поддержка нескольких складов, отдельный остаток
товара на каждом складе, операция `transfer` между складами, миграция v1→v2 без потери
данных и механизм проверки миграции. Созданы постановки задач `TASK6`–`TASK9` в `tasks/`.
План — `plans/TASK5-analytics-v2-plan.md`.

---

## 2026-12-16 — Задача: версионирование документов (пометка v1, подготовка v2)

**Промт 1:**

> предложи вариант как пометить существующие документы версией v1, чтобы отличать из от версии v2, над которой будем далее работать

**Промт 2:**

> Вариант A (рекомендую): пометка на месте + docs/versions.md + specs/v2. Утверждаю план.

Решение: выбран Вариант A — пометка документов **на месте** без переноса каталогов.
Создан реестр версий `docs/versions.md` (таблица v1/v2, git-теги, состав, статус);
восстановлено оглавление `specs/README.md` (спецификация v1); добавлены шапки-маркеры
`Версия спецификации: v1` в `specs/PROJECT.md` и `specs/01-domain.md`…`05-nfr.md`;
входные документы (`docs/project_fullstack_app-warehouse.md`, `tasks/TASK1..4.md`) помечены
как неверсионируемые; создана заготовка `specs/v2/README.md` под будущую спецификацию v2;
обновлены `README.md` и `ARCHITECTURE.md` (маркер версии + ссылки). План —
`plans/docs-versioning-v1-v2-plan.md`.

---

## 2026-12-14 — Задача: git pre-commit hook с eslint --fix

**Промт 1:**

> предложи, какую можно реализовать автоматическую проверку hook, pre-commit или аналог.
> не реализовывай - только объясни.

**Промт 2:**

> если на pre-commit повесить вызов eslint --fix , то файлы автоматически обновятся ?

**Промт 3:**

> сделай этот вариант: на pre-commit повесить вызов eslint --fix

Решение: подключены `husky@9` + `lint-staged@17` (root, `prepare: husky`), создан
`lint-staged.config.js` (ESLint `--fix` по staged-файлам backend/frontend через
`pnpm --filter … exec`) и `.husky/pre-commit`. Проверено на файле с нарушением `no-var`:
`eslint --fix` заменил `var` на `const`, а lint-staged повторно застейджил исправление.
План — `plans/pre-commit-eslint-fix-plan.md`; обновлены `README.md` и `WORKLOG.md`.

---

## 2026-12-14 — Задача: skill `warehouse-task-workflow`

**Промт 1:**

> проанализируй PROMPTS.md
> предложи какой можно реализовать skill, чтобы автоматизировать работу

**Промт 2:**

> если я создам скилл, то буду-ли я видеть, что скилл применяется

**Промт 3:**

> что делать с инструкциями в файле AGENTS.md, которые частично или полностью повторяют скилл ?

**Промт 4:**

> сохрани файл для скила warehouse-task-workflow

Решение: создан проект-локальный skill `.roo/skills-code/warehouse-task-workflow/SKILL.md`
(режим `code`) — регламент выполнения задачи из `AGENTS.md` (ведение `PROMPTS.md`, план в
`plans/`, пошаговая реализация с коммитами, запись в `WORKLOG.md`, прогон DoD-проверок).
Skill ссылается на разделы `AGENTS.md` вместо дублирования правил (единый источник правды).

---

## 2026-12-14 — Задача: исключить md-файлы из форматирования Prettier

**Промт 1:**

> можем исключить из форматирования md-файлы ?

Решение: создан `.prettierignore` с паттерном `*.md`; в скрипты `format` и `format:check`
(`package.json`) добавлен флаг `--ignore-path .prettierignore` (рядом с `.gitignore`).
Проверено: `pnpm format:check` зелёный даже при наличии заведомо неформатированного
`.md`-файла (после проверки удалён) — Markdown не проверяется и не форматируется.
Обновлён `README.md`.

---

## 2026-12-14 — Задача: исправить форматирование (Prettier)

**Промт 1:**

> Run pnpm format:check
> $ prettier --check "**/*.{ts,tsx,js,json,md,yml,yaml}" --ignore-path .gitignore
> Checking formatting...
> [warn] ARCHITECTURE.md
> [warn] backend/src/categories/categories.controller.ts
> [warn] backend/src/common/validation/validation-exception.factory.ts
> [warn] backend/src/dashboard/dashboard.service.ts
> [warn] backend/src/operations/operations.service.ts
> [warn] backend/src/seeders/005-operations.ts
> [warn] backend/test/dashboard.test.ts
> [warn] backend/test/products.test.ts
> [warn] frontend/src/api/client.ts
> [warn] frontend/src/components/badge.tsx
> [warn] frontend/src/components/pagination.tsx
> [warn] frontend/src/pages/product-detail-page.tsx
> [warn] frontend/src/stores/auth-store.spec.ts
> [warn] plans/TASK3-backend-plan.md
> [warn] pnpm-lock.yaml
> [warn] specs/PROJECT.md
> [warn] tasks/TASK3-backend.md
> [warn] tasks/TASK4-frontend.md
> [warn] Code style issues found in 18 files. Run Prettier with --write to fix.
> [ELIFECYCLE] Command failed with exit code 1.
> Error: Process completed with exit code 1.

Решение: выполнен `pnpm format` (`prettier --write "**/*.{ts,tsx,js,json,md,yml,yaml}"`),
который привёл все файлы к стилю `.prettierrc`. После этого `pnpm format:check` зелёный
(«All matched files use Prettier code style!»), что снимает падение шага
`Format check (Prettier)` в CI (`.github/workflows/ci.yml`). Дополнительно подтверждены
зелёные `pnpm lint` и `pnpm typecheck`.

---

## 2026-12-14 — Задача: GitHub Actions CI (линтер + тесты)

**Промт 1:**

> задача "добавить GitHub Actions, который запускает линтер и тесты."

Решение: создан workflow `.github/workflows/ci.yml` (триггеры `push` в main/master и
`pull_request`) — сервис `postgres:16-alpine` (БД `warehouse_test`) и шаги
`pnpm install --frozen-lockfile` → `format:check` → `lint` → `typecheck` → `build` →
`test` (с env `DATABASE_URL_TEST`/`JWT_*` для интеграционных тестов), согласно разделу
CI из `specs/05-nfr.md`. Локально подтверждены зелёные `lint` и `typecheck`; `format:check`
на Windows «красный» только из-за CRLF в рабочем дереве (в git-индексе — LF, на Linux-CI
пройдёт). План — `plans/github-actions-ci-plan.md`. Обновлены `README.md` и `WORKLOG.md`.

---

## 2026-12-14 — Задача: разделение unit- и integration-тестов backend

**Промт 1:**

> останови БД. да, давай, реализуй разделение запуска юнит-тестов без БД
> и интеграционных с БД

Решение: конфиг `backend/vitest.config.ts` переведён на `test.projects` — проект
`unit` (`src/**/*.spec.ts`, без БД) и проект `integration` (`test/**/*.test.ts`,
с `globalSetup`/`setupFiles`). Добавлены скрипты `test:unit` / `test:integration`
(backend и root), обновлён `README.md`. План — `plans/vitest-unit-integration-split-plan.md`.

---

## 2026-12-14 — Диагностика: «No test files found» для unit-теста backend

**Промт 1:**

> пытаюсь запустить тест `backend/src/common/validation/validation-exception.factory.spec.ts`
> — «No test files found».

Решение: причина не в glob-паттерне `include`, а в `globalSetup`
(`backend/test/global-setup.ts`), который требует запущенный PostgreSQL. Контейнер `db`
(compose-проект `warehouse-app`) был остановлен, из-за чего `globalSetup` падал с
`SequelizeConnectionRefusedError`, а Vitest выводил вводящее в заблуждение «No test files
found». После `docker compose up -d db` исходная команда
`pnpm --filter @warehouse/backend exec vitest run src/common/validation/validation-exception.factory.spec.ts`
успешно находит файл и проходит (2 tests passed).

---

## 2026-12-14 — Доработка C4-L1 (убрать «Разработчика»)

**Промт 1:**

> проанализируй зачем в схеме "Контекст системы (C4-L1)" добавлен Разработчик. предложи за и против.

Решение: разобран мотив включения (отражение требования «`docker compose up` одной
командой» и публикации образов) и приведены аргументы за/против; рекомендован
перенос деплоя на уровень C4-L3.

**Промт 2:**

> выполни вариант 1

Решение: из диаграммы контекста (C4-L1) убран актор «Разработчик» и внутренний
self-loop JWT-аутентификации; в раздел 9 добавлена deployment-диаграмма (C4-L3)
с разработчиком/DevOps, Docker Hub и тремя контейнерами; подразделы раздела 9
перенумерованы (9.1–9.5).

---

## 2026-12-14 — Задача: описание архитектуры проекта

**Промт 1:**

> задача "Выяснить и описать архитектуру проекта". в результате создай файл ARCHITECTURE.md

Решение: собрана информация из `README.md`, `specs/`, ключевых файлов backend
(`main.ts`, `app.module.ts`, `operations.service.ts`, `auth.service.ts`,
`jwt-auth.guard.ts`, `run-migrations.ts`) и frontend (`App.tsx`, `client.ts`,
`auth-bridge.ts`, `endpoints.ts`, `guards.tsx`), а также `docker-compose*.yml`
и `nginx.conf`. Составлен план `plans/architecture-description-plan.md`; после
согласования создан `ARCHITECTURE.md` (12 разделов, Mermaid-диаграммы context/
container/layers/ER/sequence, clickable-ссылки на код). Запись добавлена в `WORKLOG.md`.

---

## 2026-12-12 — TASK4: багфикс создания/редактирования товара

**Промт 1:**

> при создании/редактировании продукта на фронтенд получаю ошибку "Некорректный ответ сервера"
> POST /api/products

Решение: причина — в `frontend/src/api/endpoints.ts` для `POST /products` и `PUT /products/:id`
использовалась схема карточки `productCardSchema` (требует `initialStock` и `totals`), тогда как
бэкенд в этих ответах возвращает `ProductListItemDto` (без этих полей) — Zod-валидация границы
падала с `invalid_response`. Схема для `create`/`update` заменена на `productListItemSchema`
(карточка `productCardSchema` остаётся только для `GET /products/:id`). Проверено вживую:
`POST` (201) и `PUT` (200) возвращают ключи `category, createdAt, id, isActive, name, sku,
stockCount, unit, updatedAt`. Схемы категорий и операций сверены с mapper'ами бэкенда — совпадают.

---

## 2026-12-12 — TASK4: Фронтенд (план)

**Промт 1:**

> начинаем работать над задачей TASK4-frontend.md
> проанализируй, что требует разработки. составь план. сначала согласуем план.

Решение: проведён gap-анализ скелета (TASK2) против `specs/03-frontend.md` и `specs/02-api.md`,
составлен план `plans/TASK4-frontend-plan.md`: зависимости (RHF+Zod, RTL+jsdom, vitest.config),
HTTP-клиент (провайдер токена, refresh-на-401, Zod-валидация границы, AbortSignal),
auth-store (персистентность, login/logout/refresh, бутстрап `/auth/me`), роутинг и guard'ы
(`ProtectedRoute`/`RoleRoute`/layout+sidebar по роли), UI-компоненты и стили, hooks TanStack Query,
все страницы (login, каталог, карточка, формы товара, категории, журнал, дашборд),
UX идемпотентности операций, обработка ошибок/toast, тесты, Docker и документация.
План вынесен на согласование.

**Промт 2:**

> План принят — приступай к реализации

**Промт 3:**

> после каждого выполненного пункта из to-do list выполняй коммит в текущую ветку task4

Решение: реализован фронтенд по шагам плана с коммитом после каждого пункта (ветка `task4`).
Добавлены зависимости (RHF+Zod, RTL+jsdom) и vitest config; HTTP-клиент с провайдером токена,
refresh-на-401 и Zod-валидацией границы; auth-store с персистентностью и bootstrap `/auth/me`;
UI-каркас (styles.css + компоненты + Layout/Sidebar); роутинг (`ProtectedRoute`/`RoleRoute`);
hooks TanStack Query; все страницы (login, каталог, карточка, формы товара, категории, журнал,
дашборд); форма операции с идемпотентностью и защитой от двойного клика; тесты
(unit + компонентные). Команды build/typecheck/lint/test — зелёные (backend 40 + frontend 11).
`docker compose up --build` поднимает db + backend + frontend, вход `admin/admin123` через `/api`
подтверждён. Обновлены README/WORKLOG.

---

## 2026-12-12 — TASK3: Бэкенд (план)

**Промт 1:**

> начинаем работатть над задачей TASK3-backend.md
> проанализируй, что требует разработки. составь план. сначала согласуем план.

Решение: проведён gap-анализ скелета против `specs/`, составлен план
`plans/TASK3-backend-plan.md` (ошибки/фильтр, старт-раннер миграций+сидеров, JWT+guards,
DTO/валидация, маппинг контрактных ответов, dashboard-агрегаты, демо-сидеры, интеграционные
тесты T1/T3/T4). План вынесен на согласование.

**Промт 2:**

> План принят. CI — отдельной задачей; журнал по товару — новый путь
> /products/:productId/operations, старый by-product удалить

Решение: план согласован. Реализован весь бэкенд: единый формат ошибок + 422,
старт-раннер миграций/сидеров (umzug), реальный JWT + guards, DTO/валидация,
контрактные ответы, dashboard-агрегаты, демо-сидеры (54 товара, 23 операции).
Журнал по товару — `GET /api/products/:productId/operations`. Добавлены интеграционные
тесты T1/T3/T4 и CRUD/роли. Все команды (build/start/test/lint/typecheck) зелёные.

---

## 2026-12-12 — Исправление сидера ролей (ошибка upsert)

**Промт 1:**

> C:\gh\warehouse-app>pnpm --filter @warehouse/backend seed
> $ sequelize-cli db:seed:all
> ...
> == 001-roles: migrating =======
> ERROR: Cannot read properties of undefined (reading 'primaryKeys')
> [ELIFECYCLE] Command failed with exit code 1

Решение: причина — `queryInterface.upsert(...)` вызван без `options.model`
и с неверной формой аргументов. В Sequelize 6 `upsert` читает `model.primaryKeys`,
поэтому `model === undefined` бросает `TypeError`. Сидер `001-roles.ts` переписан
на идемпотентный `INSERT ... ON CONFLICT ("name") DO UPDATE` (upsert по
естественному ключу `name`).

---

## 2026-12-12 — Автосоздание БД warehouse в docker-compose

**Промт 1:**

> давай доработаем C:\gh\warehouse-app\docker-compose.yml , чтобы автоматически создавалась БД warehouse

Решение: добавлен init-скрипт `db/init/01-create-databases.sql` (идемпотентно создаёт БД `warehouse` и `warehouse_test`), примонтирован в `/docker-entrypoint-initdb.d:ro` сервиса `db`. Скрипты выполняются только на пустом `PGDATA`.

---

## 2026-12-12 — Запуск backend скриптом start

**Промт 1:**

> запусти бэкенд скриптом "start"

Решение: запускаю `pnpm start` (root → `pnpm --filter @warehouse/backend start` → `node dist/main.js`).

---

## 2026-12-12 — Исправление сборки Docker (frontend)

**Промт 1:**

> выполняю docker compose up --build
> получаю ошибку на строке RUN pnpm --filter @warehouse/frontend build
> ... Error: Cannot find module '/app/frontend/node_modules/typescript/bin/tsc' ...

Решение: причина — отсутствие `.dockerignore`, из-за чего хостовый `frontend/node_modules`
(на Windows — junction'ы с абсолютными путями) копировался в образ и затирал корректное
pnpm-дерево, установленное в контейнере. Добавлен `.dockerignore`, Dockerfile'ы приведены
к workspace-паттерну (копирование обоих package.json до `pnpm install`).

---

## 2026-12-12 — TASK2: Скелет приложения

**Промт 1:**

> начинаем работать над задачей TASK2-skeleton.md

**Промт 2:**

> если требуется создавать временные файлы, то создавай их в директории temp внутри папки репозитория. добавь это правило в AGENTS.md

Решение: в `AGENTS.md` добавлен раздел «Временные файлы» (temp/ в корне репозитория, в .gitignore).

---

## 2026-12-12 — TASK1: Аналитическая проработка

**Промт 1:**

> Начинаем работать над задачей tasks\TASK1-analytics.md

**Промт 2:**

> Начинаем работать над аналитикой проекта. Прочитай содержимое проекта.

**Промт 3:**

> в Сущности явно добавь сущность Роль

**Промт 4:**

> расскажи как используются stockCount и initialStock

**Промт 5:**

> как будет работать дозагрузка товара на склад?

Решение: отдельный тип операции `restock` (только admin), BR-2 расширен на +Σ(restock).

**Промт 6:**

> инварианты вычисляем по БД?

Ответ: нет. Инварианты сохраняются механизмами (БД constraints + атомарная транзакция в приложении), по БД только проверяются тестами и агрегатами.

**Промт 7:**

> посмотри какие constraints можно проверять как инварианты в коде. напиши предложения

Решение: добавлены таблицы C1–C16 (рантайм-проверки в коде) и T1–T5 (проверки тестами) в `specs/01-domain.md`. BR-1…BR-7 привязаны к соответствующим C/T-инвариантам.

**Промт 8:**

> да (переходим к specs/02-api.md — контракты API)

Решение: создан `specs/02-api.md` — REST контракты: auth (login/refresh/me, JWT), categories, products (поиск/фильтры), operations (issue/return/restock с Idempotency-Key), journal, dashboard, матрица ролей, единый формат ошибок с machine codes.

**Промт 9:**

> да (продолжаем — specs/03-frontend.md)

Решение: создан `specs/03-frontend.md` — React + Vite + TanStack Query + Zustand + React Router; страницы (login, каталог, карточка, операции, категории, журнал, дашборд); UX идемпотентности (key на форму, защита от двойного клика); обработка ошибок; тестирование фронтенда.

**Промт 10:**

> да (продолжаем — specs/04-database.md)

Решение: создан `specs/04-database.md` — PostgreSQL 16, схема (roles/users/categories/products/operations) с CHECK/UNIQUE/FK/индексами; псевдокод транзакции операции (FOR UPDATE + идемпотентность); миграции sequelize-cli (5 шагов, обратимые); сидеры демо-данных; персистентность volume.

**Промт 11:**

> да (завершаем спецификацию — 05-nfr.md + specs/README.md + обновление README/WORKLOG)

Решение: созданы `specs/05-nfr.md` (docker compose, Swagger, тесты T1–T5, CI GitHub Actions, безопасность, DoD) и `specs/README.md` (оглавление + таблица решений сложного места). Обновлены корневой `README.md` (ссылка на спецификацию) и `WORKLOG.md`.

---
