# План: выяснить и описать архитектуру проекта (ARCHITECTURE.md)

## Цель

Собрать и зафиксировать в едином документе `ARCHITECTURE.md` архитектуру
full-stack приложения «Склад»: контекст системы, слои, компоненты, потоки данных,
принятые решения (в т.ч. «сложное место») и инфраструктуру развёртывания.

## Источники информации

- [`README.md`](../README.md) — общее описание, команды, структура.
- [`specs/PROJECT.md`](../specs/PROJECT.md), [`specs/01-domain.md`](../specs/01-domain.md),
  [`specs/04-database.md`](../specs/04-database.md) — домен, БД, инварианты.
- [`backend/src/main.ts`](../backend/src/main.ts), [`backend/src/app.module.ts`](../backend/src/app.module.ts) —
  точка входа и корневой модуль backend.
- [`backend/src/operations/operations.service.ts`](../backend/src/operations/operations.service.ts) —
  транзакционное ядро (FOR UPDATE + идемпотентность).
- [`frontend/src/App.tsx`](../frontend/src/App.tsx), [`frontend/src/api/client.ts`](../frontend/src/api/client.ts) —
  роутинг и HTTP-клиент фронтенда.
- [`docker-compose.yml`](../docker-compose.yml), [`docker-compose.yml.with-build`](../docker-compose.yml.with-build),
  [`frontend/nginx.conf`](../frontend/nginx.conf) — инфраструктура.
- [`AGENTS.md`](../AGENTS.md), [`WORKLOG.md`](../WORKLOG.md) — процесс и история.

## Структура будущего ARCHITECTURE.md

1. **Обзор** — назначение системы, стек, тип (monorepo, SPA + REST + SQL).
2. **Контекст системы (C4-L1)** — акторы (admin, employee), внешние системы (Docker, БД).
3. **Контейнеры (C4-L2)** — frontend (nginx), backend (NestJS), БД (PostgreSQL), Swagger.
4. **Backend: слои и компоненты** — модули NestJS, глобальные guard'ы/фильтр,
   DTO-валидация, мапперы, миграции/сидеры при старте.
5. **Frontend: слои и компоненты** — контракт-типы + Zod, HTTP-клиент с refresh,
   hooks (TanStack Query), pages/components, Zustand-store, роутинг и guard'ы.
6. **Домен и модель данных** — сущности и связи, ключевые constraints/индексы.
7. **Ключевые потоки (sequence)** — логин + refresh, выдача товара (issue),
   идемпотентный повтор, конкурентная выдача последней единицы.
8. **Сквозные механизмы** — аутентификация/авторизация (JWT + роли),
   идемпотентность, обработка ошибок (единый формат), пагинация.
9. **Инфраструктура и развёртывание** — docker compose (2 варианта), nginx-прокси,
   volume/персистентность, миграции/сидеры, Swagger.
10. **Принятые архитектурные решения и компромиссы** — материализованный stock_count,
    Role как сущность, restock, soft-delete, ограничения (фильтр по пользователю в UI).
11. **Схема зависимостей** — Mermaid-диаграммы (context, container, sequence).
12. **Ссылки** — на specs, README, plans.

## Формат и требования

- Язык — русский; стиль — как в `specs/`.
- Диаграммы — Mermaid (без двойных кавычек и круглых скобок внутри `[]`).
- Ссылки на код — в формате clickable markdown с указанием пути и строки.
- Файл размещается в корне репозитория: `ARCHITECTURE.md`.
- Запись о завершении — в [`WORKLOG.md`](../WORKLOG.md).

## Критерии готовности (DoD)

- `ARCHITECTURE.md` создан в корне и описывает все 12 разделов.
- Диаграммы Mermaid корректны (парсятся).
- Нет противоречий с `specs/` и фактическим кодом.
- Ссылки на файлы/строки валидны.
