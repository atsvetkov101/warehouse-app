# Спецификация: Full-stack приложение «Склад»

Спецификация описывает **что** будем разрабатывать (этап 1 задания). Код — на следующем
этапе (сkeleton, см. `tasks/TASK2-skeleton.md`).

## Состав

| Файл | Содержание |
|---|---|
| [01-domain.md](./01-domain.md) | Доменные сущности (Role, User, Category, Product, Operation), связи, бизнес-правила BR-1…BR-7, инварианты (БД + приложение), проверки в коде C1–C16, проверки тестами T1–T5, модель «сложного места», жизненный цикл остатка |
| [02-api.md](./02-api.md) | Контракты REST API: auth (JWT), categories, products (поиск/фильтры/карточка), operations (issue/return/restock + Idempotency-Key), журнал, dashboard, матрица ролей, формат ошибок |
| [03-frontend.md](./03-frontend.md) | React + Vite + TanStack Query + Zustand + React Router; страницы; UX идемпотентности; обработка ошибок; тестирование |
| [04-database.md](./04-database.md) | PostgreSQL 16: схема, constraints, индексы, транзакция операции, миграции, сидеры, персистентность |
| [05-nfr.md](./05-nfr.md) | Нефункциональные требования: docker compose, Swagger, тесты, CI, безопасность, DoD |

## Приложение состоит из 3 частей

1. **Backend** — Node.js 24 + NestJS 12 + TypeScript, REST API + Swagger.
2. **Frontend** — React + Vite + TanStack Query (SPA).
3. **База данных** — PostgreSQL 16 (`postgres:16-alpine`), Sequelize ORM.

## Функциональность

- Товары, категории, остатки.
- Выдача и возврат: кому, сколько, когда (+ дозагрузка `restock` — только admin).
- Роли: администратор ведёт каталог, сотрудник выдаёт и принимает.
- Поиск по названию, категории, наличию.
- Журнал операций по каждому товару.
- Дашборд: сводка, топ выдачи, лента активности.

## Сложное место (и как решается)

| Проблема | Решение | Где |
|---|---|---|
| Двое одновременно выдают последнюю единицу | `SELECT … FOR UPDATE` в транзакции: один 200, второй 409 `insufficient_stock` | 01-domain, 04-database |
| Двойной клик / повтор не создаёт вторую выдачу | Client-generated `Idempotency-Key` + `UNIQUE` на `operations.idempotency_key`; повтор → 200 с той же операцией | 01-domain (BR-4), 02-api, 03-frontend |
| Остаток всегда сходится с журналом | Материализованный `stock_count` + атомарная транзакция (UPDATE + INSERT в одном COMMIT) + интеграционный тест BR-2 | 01-domain (BR-2, T1), 04-database |

## Демо-данные

- Пользователи: 1 администратор (`admin`/`admin123`), 2 сотрудника (`employee1`, `employee2` / `emp123`).
- 50+ товаров в 5–6 категориях, 20+ операций (issue/return/restock).
- Загружаются сидерами при `docker compose up`, идемпотентно.

## Ссылки

- Общее задание: [`docs/project_fullstack_app-warehouse.md`](../docs/project_fullstack_app-warehouse.md)
- Задание аналитики: [`tasks/TASK1-analytics.md`](../tasks/TASK1-analytics.md)
- Стиль кода: [`docs/ai/CODINGSTYLE.md`](../docs/ai/CODINGSTYLE.md)
