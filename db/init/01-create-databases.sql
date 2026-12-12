-- Идемпотентное создание баз данных при первой инициализации контейнера PostgreSQL.
-- Выполняется docker-entrypoint.sh из /docker-entrypoint-initdb.d только на пустом PGDATA.
-- Защита от повторного создания (ON_ERROR_STOP=1 в entrypoint) — через проверку pg_database.

SELECT 'CREATE DATABASE warehouse'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'warehouse')
\gexec

SELECT 'CREATE DATABASE warehouse_test'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'warehouse_test')
\gexec
