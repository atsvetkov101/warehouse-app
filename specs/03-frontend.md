# 03. Фронтенд

> **Версия спецификации: v1** · Статус: ✅ релиз v1 · Преемник: [v2](./v2/README.md)
> Реестр версий: [`docs/versions.md`](../docs/versions.md)

SPA на **React + Vite + TanStack Query**. Типизация TypeScript (`strict`).
Состояние аутентификации — **Zustand**. Роутинг — **React Router**.

## Стек

| Назначение          | Библиотека                                                        |
| ------------------- | ----------------------------------------------------------------- |
| UI-фреймворк        | React 18                                                          |
| Сборка              | Vite 8                                                            |
| Запросы к API / кэш | TanStack Query v5                                                 |
| Состояние auth      | Zustand                                                           |
| Роутинг             | React Router v7                                                   |
| Валидация форм      | React Hook Form + Zod                                             |
| HTTP-клиент         | fetch-обёртка (без axios) с interceptors для Bearer и 401-refresh |

## Структура проекта (frontend/)

```
frontend/
├── src/
│   ├── main.tsx                 — точка входа
│   ├── App.tsx                  — роутер + providers
│   ├── api/                     — HTTP-клиент, endpoint-функции, типы
│   │   ├── client.ts            — fetch-обёртка: Bearer, refresh на 401, ошибки
│   │   ├── auth.ts
│   │   ├── categories.ts
│   │   ├── products.ts
│   │   ├── operations.ts
│   │   └── dashboard.ts
│   ├── stores/
│   │   └── auth-store.ts        — Zustand: user, accessToken, refreshToken, login/logout
│   ├── hooks/                   — TanStack Query hooks (useProducts, useOperations, …)
│   ├── components/              — переиспользуемые UI (Table, Modal, Badge, Pagination, …)
│   ├── pages/                   — страницы (по роуту)
│   ├── features/                — feature-слои (product-card, operation-form, …)
│   ├── lib/
│   │   └── idempotency.ts       — генерация и хранение idempotency key на форму
│   └── types/                   — типы API (зеркало 02-api.md)
├── index.html
├── vite.config.ts
├── tsconfig.json
└── package.json
```

## Аутентификация и роутинг

- При загрузке: если есть `accessToken` в store → `GET /auth/me` → при успехе пользователь
  авторизован, при 401 → попытка `POST /auth/refresh` → при неудаче → redirect на `/login`.
- **ProtectedRoute** — обёртка: без валидного пользователя редирект на `/login`.
- **RoleRoute** — обёртка для admin-зон: без роли `admin` редирект на `/` (не 403-страница,
  чтобы employee не видел admin-маршрутов в навигации).
- Навигация (sidebar) рендерится по роли: у employee нет пунктов «Категории (управление)»
  и «Дозагрузка».

## Страницы

### /login

- Форма: `username`, `password`. Submit → `POST /auth/login` → токи в store → redirect `/`.
- Ошибки: `unauthorized` (неверный логин/пароль), `user_inactive`.

### / (Каталог товаров)

Главная страница для обеих ролей.

- **Поиск/фильтры** (панель сверху):
  - Текст по названию (`name`)
  - Категория (select из `GET /categories`)
  - Наличие: все / есть (inStock=true) / нет (inStock=false)
- **Таблица**: название, артикул (sku), категория, единица, остаток (badge: зелёный >0,
  красный =0), статус (активен/неактивен для admin).
- **Пагинация** (pageSize 20).
- Клик по строке → `/products/:id`.
- Для admin — кнопка «+ Товар» (открывает modal создания) и иконки редактирования/удаления.

### /products/:id (Карточка товара)

- Шапка: название, sku, категория, единица, статус.
- **Остаток**: крупно `stockCount`; для admin — также `initialStock` и `totals`
  (issued / returned / restocked).
- **Кнопки операций** (видимы по роли и активному статусу товара):
  - «Выдать» — для employee и admin (если `isActive` и `stockCount > 0`).
  - «Вернуть» — для employee и admin (если `isActive`).
  - «Дозагрузить» — только admin (если `isActive`).
- **Журнал операций** — таблица: дата, тип (бейдж), количество, кто (user.displayName),
  получатель (recipientName), комментарий. Фильтр по типу. Пагинация.

### /products/new, /products/:id/edit (admin only)

- Форма создания/редактирования товара: name, sku, categoryId (select), unit, initialStock
  (только при создании).
- Редактирование **не** меняет `stockCount`/`initialStock` (BR-2, T2) — поля не редактируемы.

### /categories (admin only)

- Список категорий с `productCount`.
- CRUD через modals: создание, редактирование, удаление (с предупреждением при
  `category_in_use`).

### /operations (Глобальный журнал)

- Таблица всех операций: дата, товар, тип, количество, пользователь, получатель.
- Фильтры: тип, товар, пользователь, период (from/to).
- Пагинация.

### /dashboard

- **Карточки-сводка** (`GET /dashboard/summary`): всего товаров, активных, сумма остатков,
  нет в наличии, операций по типам.
- **Топ выдачи** (`GET /dashboard/top-issued`): таблица топ-N по периоду (select 24h/7d/30d/all).
- **Лента активности** (`GET /dashboard/activity`): последние операции.

## Формы операций и идемпотентность (ключевой UX)

Механизм из 01-domain «Двойной клик» / BR-4:

1. При **открытии** модальной формы (выдача/возврат/дозагрузка) вызывается
   `makeIdempotencyKey()` → `crypto.randomUUID()`. Ключ хранится в локальном state формы
   (не в query-кэше, не в URL).
2. Кнопка «Подтвердить» отправляет `POST /operations/…` с заголовком `Idempotency-Key`.
3. После **успешного** отправления (201) — форма закрывается, ключ **сбрасывается**.
4. При повторном открытии формы генерируется **новый** ключ.
5. Защита от двойного клика:
   - Кнопка сразу уходит в `disabled` + спиннер после первого submit.
   - Даже если запрос уйдёт дважды (network retry), одинаковый `Idempotency-Key` →
     сервер вернёт 200 с той же операцией, дубля не будет (C5, T4).
6. При ошибке 409 `insufficient_stock` — показать `details.available` и `details.requested`,
   форма остаётся открытой, ключ **не** сбрасывается (повтор с тем же ключом корректен).

## Обработка ошибок (UX)

- HTTP-клиент нормализует тело ошибки из 02-api.md в тип `ApiError { error, message, details }`.
- TanStack Query mutation: `onError` → toast с `message` (человеческий, русский).
- `401` в середине сессии → прозрачный refresh → retry запроса один раз; при неудаче → logout.
- `403` → toast «Недостаточно прав» (не должно случаться при корректной навигации).
- `409` → toast с конкретным кодом (например, «Недостаточно товара: доступно 0, запрошено 1»).

## Типизация

- Типы API в `src/types/` зеркалят 02-api.md (request/response по каждому endpoint).
- Доменные примитивы (OperationType, RoleName) — `as const`-объекты + union (по CODINGSTYLE,
  без `enum`).
- Никакого `any`; внешние данные (fetch response) валидируются Zod-схемой на границе
  в `api/client.ts` перед попаданием в компонент.

## Тестирование фронтенда

- Unit (Vitest + React Testing Library): `idempotency.ts` (генерация/сброс ключа),
  auth-store (login/logout/refresh), нормализация ошибок HTTP-клиента.
- Компонентные: форма операции (двойной клик → один запрос, disabled state),
  карточка товара (кнопки по роли).
- Мокаем границы: fetch (MSW или vi.mock), время.
