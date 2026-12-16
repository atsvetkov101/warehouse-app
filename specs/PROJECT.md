# Спецификация: Full-stack приложение «Склад»

> **Версия спецификации: v1** · Статус: ✅ релиз v1 · Преемник: [v2](./v2/README.md) (в разработке)
> Реестр версий: [`docs/versions.md`](../docs/versions.md) · Оглавление: [`specs/README.md`](./README.md)

Спецификация описывает **что** будем разрабатывать (этап 1 задания). Код — на следующем
этапе (сkeleton, см. `tasks/TASK2-skeleton.md`).

## Состав

| Файл                               | Содержание                                                                                                                                                                                                                   |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [01-domain.md](./01-domain.md)     | Доменные сущности (Role, User, Category, Product, Operation), связи, бизнес-правила BR-1…BR-7, инварианты (БД + приложение), проверки в коде C1–C16, проверки тестами T1–T5, модель «сложного места», жизненный цикл остатка |
| [02-api.md](./02-api.md)           | Контракты REST API: auth (JWT), categories, products (поиск/фильтры/карточка), operations (issue/return/restock + Idempotency-Key), журнал, dashboard, матрица ролей, формат ошибок                                          |
| [03-frontend.md](./03-frontend.md) | React + Vite + TanStack Query + Zustand + React Router; страницы; UX идемпотентности; обработка ошибок; тестирование                                                                                                         |
| [04-database.md](./04-database.md) | PostgreSQL 16: схема, constraints, индексы, транзакция операции, миграции, сидеры, персистентность                                                                                                                           |
| [05-nfr.md](./05-nfr.md)           | Нефункциональные требования: docker compose, Swagger, тесты, CI, безопасность, DoD                                                                                                                                           |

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

| Проблема                                       | Решение                                                                                                            | Где                                   |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------- |
| Двое одновременно выдают последнюю единицу     | `SELECT … FOR UPDATE` в транзакции: один 200, второй 409 `insufficient_stock`                                      | 01-domain, 04-database                |
| Двойной клик / повтор не создаёт вторую выдачу | Client-generated `Idempotency-Key` + `UNIQUE` на `operations.idempotency_key`; повтор → 200 с той же операцией     | 01-domain (BR-4), 02-api, 03-frontend |
| Остаток всегда сходится с журналом             | Материализованный `stock_count` + атомарная транзакция (UPDATE + INSERT в одном COMMIT) + интеграционный тест BR-2 | 01-domain (BR-2, T1), 04-database     |

## Демо-данные

- Пользователи: 1 администратор (`admin`/`admin123`), 2 сотрудника (`employee1`, `employee2` / `emp123`).
- 50+ товаров в 5–6 категориях, 20+ операций (issue/return/restock).
- Загружаются сидерами при `docker compose up`, идемпотентно.

## Ссылки

- Общее задание: [`docs/project_fullstack_app-warehouse.md`](../docs/project_fullstack_app-warehouse.md)
- Задание аналитики: [`tasks/TASK1-analytics.md`](../tasks/TASK1-analytics.md)
- Стиль кода: [`docs/ai/CODINGSTYLE.md`](../docs/ai/CODINGSTYLE.md)


### Элементы запуска приложения
```bash

# 3. Миграции и сидеры выполняются автоматически при старте backend
#    (после подключения к БД, идемпотентно).
#    Вручную (опционально):
pnpm --filter @warehouse/backend migrate:up
pnpm --filter @warehouse/backend seed

```

### Docker-образы
образы были созданы через docker-compose.yml.with-build

помечены тегами
docker tag warehouse-backend atsvetkov2020/warehouse-backend:latest
docker tag warehouse-frontend atsvetkov2020/warehouse-frontend:latest

залиты на docker.io
docker push atsvetkov2020/warehouse-backend:latest
docker push atsvetkov2020/warehouse-frontend:latest

### Статус TASK2

Скелет готов: структура создана, все команды package.json выполняются,
API-контракт между бэком и фронтом зафиксирован в `frontend/src/types/api.ts`
и Swagger'е.

### Статус TASK3 (бэкенд)

Бэкенд реализован полностью по `specs/`:

- **Auth**: реальный JWT (access 15 мин / refresh 7 дней), `login` / `refresh` / `me`,
  глобальные `JwtAuthGuard` (проверка активности пользователя) и `RolesGuard`
  (`@Public`, `@Roles`, `@CurrentUser`).
- **Единый формат ошибок** `{ error, message, details?, idempotencyKey?, timestamp }`,
  `422 validation_failed` на ошибки DTO.
- **Categories**: CRUD, `productCount`, поиск/сортировка, `204` на удаление,
  `409 category_taken` / `category_in_use`.
- **Products**: список (поиск по названию, фильтры `sku`/`categoryId`/`inStock`,
  default `isActive=true`, `initialStock` скрыт), карточка с `totals`,
  `POST/PUT/DELETE` (soft-delete), `409 sku_taken`, `404 not_found`.
- **Operations**: `issue` / `return` / `restock` в одной транзакции (`SELECT … FOR UPDATE`),
  обязательный `Idempotency-Key` (UUID) — повтор возвращает `200` без дубля,
  `restock` только admin, `recipientName` обязателен для `issue`,
  `409 insufficient_stock` / `product_inactive`.
- **Журналы**: `GET /api/products/:productId/operations` (по товару),
  `GET /api/operations` (глобальный, фильтры `type`/`productId`/`userId`/`from`/`to`).
- **Dashboard**: `summary` (в т.ч. `operationsByType`), `top-issued`, `activity`.
- **Старт-раннер** миграций и сидеров (`umzug`, таблицы `SequelizeMeta`/`SequelizeData`,
  совместимо с `sequelize-cli`); выполняется при старте после подключения к БД.
- **Демо-данные**: 3 пользователя, 6 категорий, 54 товара, 23 операции
  (согласованы по BR-2).
- **Тесты**: unit + интеграционные на реальном PostgreSQL — T1 (сходимость остатка),
  T3 (конкурентная выдача), T4 (идемпотентность), CRUD/поиск/роли/soft-delete.

CI (GitHub Actions) — отдельная задача.

### Статус TASK4 (фронтенд)

SPA реализован полностью по `specs/03-frontend.md`:

- **Аутентификация**: форма `/login` (React Hook Form + Zod), JWT-токены в Zustand-store
  с персистентностью (localStorage), bootstrap `GET /auth/me`, прозрачный refresh на 401.
- **HTTP-клиент**: fetch-обёртка с Bearer, refresh-на-401 + retry, нормализация ошибок,
  Zod-валидация ответов на границе (`frontend/src/api/client.ts`,
  `frontend/src/types/api.schemas.ts`).
- **Роутинг**: `ProtectedRoute` / `RoleRoute` / layout со sidebar по роли.
- **Страницы**:
  - `/` — каталог: поиск по названию, фильтры по категории и наличию, таблица
    (остаток-badge, статус для admin), пагинация; для admin — создание, редактирование
    и деактивация товара.
  - `/products/:id` — карточка: крупный остаток, для admin `initialStock` и `totals`,
    кнопки операций по роли/статусу, журнал операций с фильтром по типу.
  - `/products/new`, `/products/:id/edit` (admin) — форма товара (остаток не редактируется).
  - `/categories` (admin) — список с `productCount`, CRUD через модалки, предупреждение
    `category_in_use`.
  - `/operations` — глобальный журнал с фильтрами тип/товар/период и пагинацией.
  - `/dashboard` — сводка, топ выдачи и лента активности по периодам.
- **UX идемпотентности**: `Idempotency-Key` генерируется при открытии формы операции,
  не сбрасывается при 409 `insufficient_stock` (показываются `available`/`requested`),
  защита от двойного клика (disabled + спиннер).
- **Тесты**: unit (idempotency, auth-store, нормализация ошибок) + компонентные
  (форма операции — двойной клик; карточка — кнопки по роли).
- Все команды (`build` / `typecheck` / `lint` / `test`) — зелёные; `docker compose up --build`
  поднимает db + backend + frontend (SPA на http://localhost:8080).

**Ограничение**: фильтр по пользователю в глобальном журнале не реализован — в API нет
endpoint'а для списка пользователей (параметр `userId` у `GET /operations` доступен,
но UI-источник данных отсутствует).


