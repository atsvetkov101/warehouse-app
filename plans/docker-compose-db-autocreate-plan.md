# План: Автосоздание БД warehouse в docker-compose

## Цель

Обеспечить автоматическое создание базы данных `warehouse` (а также `warehouse_test`)
при `docker compose up`, без ручных действий и без зависимости от порядка старта.

## Текущее состояние

- Сервис `db` уже задаёт `POSTGRES_DB: warehouse` — официальный образ `postgres:16-alpine`
  создаёт эту БД при **первой** инициализации (пустой PGDATA/volume).
- Init-скриптов нет; `warehouse_test` (нужна тестам, см. `.env.example` и
  `backend/config/sequelize-config.js`) не создаётся автоматически.

## Шаги

1. Добавить `db/init/01-create-databases.sql` — идемпотентное создание
   `warehouse` и `warehouse_test` (через `\gexec` + проверку `pg_database`).
2. Примонтировать `./db/init` в `/docker-entrypoint-initdb.d:ro` сервиса `db`
   в `docker-compose.yml`.
3. Проверить конфигурацию: `docker compose config`.
4. Обновить `WORKLOG.md` и `PROMPTS.md`.

## Примечание

- Скрипты из `/docker-entrypoint-initdb.d` выполняются только на пустом `PGDATA`.
  Если volume уже инициализирован ранее — для повторного прогона нужно
  `docker compose down -v` (удаление тома `pgdata`).
- Скрипт идемпотентен: повторный запуск (на пересозданном томе) не падает на
  существующих БД.
