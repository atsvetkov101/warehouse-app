# План: Исправление сидера ролей (ошибка upsert)

## Цель

Устранить падение `pnpm --filter @warehouse/backend seed` с ошибкой
`Cannot read properties of undefined (reading 'primaryKeys')` и сделать сидер
идемпотентным (upsert по естественному ключу `name`).

## Текущее состояние

- Команда `seed` запускает `sequelize-cli db:seed:all`, который выполняет
  `backend/src/seeders/001-roles.ts`.
- Сидер вызывает `queryInterface.upsert('roles', [r], ['name'], ['description'])`.

## Причина

В Sequelize 6 сигнатура метода —
`upsert(tableName, insertValues, updateValues, where, options)`, и внутри он
обращается к `options.model.primaryKeys`
(`lib/dialects/abstract/query-interface.js`). Сидер не передаёт `options.model`
(и вообще `options`), поэтому `model === undefined`, и чтение
`model.primaryKeys` бросает `TypeError`.

Дополнительно форма аргументов неверна: `insertValues` должен быть одним
объектом, `updateValues` — объектом «колонка → значение», `where` — объектом
идентификации строки.

## Шаги

1. Переписать `backend/src/seeders/001-roles.ts` на идемпотентный
   `INSERT ... ON CONFLICT ("name") DO UPDATE SET "description" = EXCLUDED."description"`
   (PostgreSQL, upsert по естественному ключу `name`). Не зависит от модели.
2. Зафиксировать промт в `PROMPTS.md`.
3. Добавить запись в `WORKLOG.md`.
4. Проверки: `typecheck`, `lint`, `build`, `test`.
5. Проверить запуск `pnpm --filter @warehouse/backend seed` (в т.ч. повторный —
   идемпотентность).

## Примечание

- `queryInterface.sequelize` доступен в сидере и предоставляет `query`.
- Проект использует только PostgreSQL (см. `backend/config/sequelize-config.js`),
  поэтому `ON CONFLICT` — корректный и предсказуемый вариант.
