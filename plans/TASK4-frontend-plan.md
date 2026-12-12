# План: TASK4 — Фронтенд «Склад» (полная реализация SPA)

## Цель

Реализовать **все экраны фронтенда** согласно `specs/03-frontend.md` и `specs/02-api.md`:
аутентификация (форма логина), каталог товаров с поиском/фильтрами, карточка товара с
журналом операций, операции (выдача/возврат/дозагрузка) с UX идемпотентности, категории
(admin), глобальный журнал, дашборд. Соблюсти роли (admin/employee) в навигации и на экранах.

Definition of Done: все страницы реализованы; команды `build` / `start` / `dev` / `test` /
`lint` / `typecheck` из `package.json` проходят успешно; фронтенд поднимается в Docker и работает.

Входные данные: `tasks/TASK4-frontend.md`, `specs/03-frontend.md`, `specs/02-api.md`,
`specs/01-domain.md`, `docs/ai/CODINGSTYLE.md`, `README.md`.

## Текущее состояние (скелет TASK2)

Уже есть:

- `src/types/api.ts` — типизированный контракт (зеркало `specs/02-api.md`).
- `src/api/client.ts` — fetch-обёртка: Bearer (через `window.__token`), нормализация `ApiError`.
- `src/api/endpoints.ts` — функции по всем группам endpoint'ов (auth/categories/products/operations/dashboard).
- `src/stores/auth-store.ts` — Zustand: `user`, `accessToken`, `refreshToken`, `setTokens`, `logout`.
- `src/lib/idempotency.ts` + `idempotency.spec.ts` — генерация/сброс ключа.
- `src/pages/login-page.tsx` — форма на `useState` без валидации.
- `src/pages/catalog-page.tsx` — таблица без фильтров/пагинации/ролей.
- `src/App.tsx` — роутер только `/login` и `/`, без providers/guard'ов/бутстрапа.
- `vite.config.ts` (proxy `/api`), `tsconfig.json` (strict + `@/*`), Docker (nginx + proxy).

## Разрывы (gap-анализ) — что требует разработки

### 1. Зависимости и тест-инфраструктура

- **Нет `react-hook-form` + `@hookform/resolvers`** — спецификация требует RHF + Zod для форм.
- **Нет тестовых библиотек**: `@testing-library/react`, `@testing-library/jest-dom`,
  `@testing-library/user-event`, `jsdom` (спецификация: Vitest + React Testing Library).
- **Нет `vitest.config.ts`** во фронтенде — текущий `idempotency.spec.ts` крутится в node-окружении;
  для компонентных тестов нужны `jsdom` и `setup`-файл.
- Mocking fetch — `vi.mock` (без добавления MSW, чтобы не плодить зависимости; спецификация
  допускает «MSW или vi.mock»).

### 2. HTTP-клиент (`src/api/client.ts`)

- Токен берётся из `(window as …).__token` — **хак**; нужен провайдер токена из auth-store
  (без циклической зависимости).
- **Нет refresh на 401**: прозрачное обновление access-токена + retry запроса один раз;
  при неудаче — logout. `POST /auth/refresh` исключается из логики (защита от цикла).
- **Нет Zod-валидации ответов** на границе (спецификация: «внешние данные валидируются
  Zod-схемой в `api/client.ts`»). Нужны схемы ответов + параметр `schema` у запроса.
- Нужен `AbortSignal` в запросах (отмена при размонтировании/смене фильтров).

### 3. Auth-store и бутстрап сессии (`src/stores/auth-store.ts`)

- Нет **персистентности** токенов (localStorage) — после перезагрузки сессия теряется.
- Нет действий `login` / `logout` / `refresh` и флага `isInitializing`.
- Нет бутстрапа: при загрузке, если есть токен → `GET /auth/me` → при 401 → `POST /auth/refresh`
  → при неудаче → redirect `/login`.

### 4. Роутинг, providers, guard'ы, layout (`src/App.tsx`)

- Только два маршрута. Нужны: `/`, `/products/:id`, `/products/new` (admin),
  `/products/:id/edit` (admin), `/categories` (admin), `/operations`, `/dashboard`, `/login`.
- **Нет `ProtectedRoute`** (без валидного пользователя → `/login`).
- **Нет `RoleRoute`** для admin-зон (без роли `admin` → `/`, не 403-страница).
- **Нет layout с sidebar**, навигация рендерится по роли (у employee нет «Категории (управление)»
  и «Дозагрузка»).
- `QueryClient` без настроек (retry, staleTime, обработка 401).

### 5. Переиспользуемые компоненты и стили (`src/components/`)

- Нет компонентов: `Table`, `Modal`, `Badge` (остаток/тип операции), `Pagination`, `Button`,
  `Input`/`Select`/`Field`, `Spinner`, `Toast`/уведомления, `EmptyState`, `ConfirmDialog`,
  `Sidebar`/`Layout`.
- **Стили**: сейчас инлайн-стили. Нужен единый подход без тяжёлых UI-зависимостей —
  глобальный CSS с токенами (CSS variables) + классы компонентов.

### 6. Hooks (TanStack Query) (`src/hooks/`)

- Нет query/mutation hooks: `useProducts`, `useProduct`, `useCategories`, `useOperations`
  (глобальный), `useProductOperations`, `useDashboardSummary`, `useTopIssued`, `useActivity`,
  `useCreateProduct`/`useUpdateProduct`/`useDeleteProduct`,
  `useCreateCategory`/`useUpdateCategory`/`useDeleteCategory`,
  `useIssue`/`useReturn`/`useRestock` (mutation'ы с `Idempotency-Key`).
- Нужны соглашения по `queryKey` и инвалидации кэша (после операций — товар/журнал/dashboard).

### 7. Страницы (`src/pages/`)

- **/login** — форма (RHF + Zod): `username`, `password`; submit → токены в store → `/`;
  ошибки `unauthorized` / `user_inactive`.
- **/ (Каталог)** — панель фильтров (`name`, категория из `GET /categories`, наличие
  все/есть/нет), таблица (название, sku, категория, единица, остаток-badge зелёный/красный,
  статус для admin), пагинация `pageSize 20`, клик по строке → карточка; для admin —
  «+ Товар», иконки редактирования/удаления.
- **/products/:id** — шапка; крупный `stockCount`; для admin `initialStock` + `totals`
  (issued/returned/restocked); кнопки операций по роли/статусу/остатку; журнал операций
  (дата, тип-бейдж, количество, кто, получатель, комментарий) с фильтром по типу и пагинацией.
- **/products/new**, **/products/:id/edit** (admin) — форма товара: `name`, `sku`,
  `categoryId` (select), `unit`, `initialStock` (только при создании); при редактировании
  `stockCount`/`initialStock` не редактируются.
- **/categories** (admin) — список с `productCount`; CRUD через modals; предупреждение при
  `category_in_use`.
- **/operations** — глобальный журнал: таблица + фильтры (тип, товар, пользователь, период
  from/to), пагинация.
- **/dashboard** — карточки-сводка (`summary`), топ выдачи (`top-issued`, период
  24h/7d/30d/all), лента активности (`activity`).

### 8. Формы операций и идемпотентность (`src/features/`)

- Компонент операции (модальная форма для выдача/возврат/дозагрузка) с жизненным циклом ключа:
  1. При **открытии** — `makeIdempotencyKey()`, ключ в локальном state формы.
  2. Submit → `POST /operations/…` с заголовком `Idempotency-Key`.
  3. При успехе (201) — форма закрывается, ключ **сбрасывается**.
  4. При повторном открытии — **новый** ключ.
  5. Защита от двойного клика: кнопка `disabled` + спиннер после первого submit.
  6. При 409 `insufficient_stock` — показать `details.available` / `details.requested`,
     форма открыта, ключ **не** сбрасывается.
- `features/`: `operation-form`, `product-form`, `product-card`, `category-form`, `filters`.

### 9. Обработка ошибок (UX)

- Нормализация `ApiError` в клиенте (уже есть) + toast с человеческим `message`.
- `401` в середине сессии → прозрачный refresh → retry один раз; при неудаче → logout.
- `403` → toast «Недостаточно прав»; `409` → toast с конкретным кодом
  («Недостаточно товара: доступно N, запрошено M»).
- Система toast-уведомлений (контекст/провайдер).

### 10. Типы и Zod-схемы (`src/types/`)

- Zod-схемы ответов/запросов, зеркалящие `api.ts`; валидация на границе в клиенте.
- Дополнить `endpoints.ts` параметрами, которых нет: `sortBy`/`sortDir` (products/categories/
  operations), `sku`/`isActive` (products), `name` (categories), `productId`/`userId`/`from`/`to`
  (operations), `type` (журнал по товару).
- Тип `MeResponse` (`PublicUser` + `isActive`).

### 11. Тесты

- Unit: `idempotency.ts` (есть), `auth-store` (login/logout/refresh), нормализация ошибок клиента.
- Компонентные (RTL + jsdom): форма операции (двойной клик → один запрос, disabled state),
  карточка товара (кнопки по роли/статусу).
- Mock границ: `fetch` (`vi.mock`), время.

### 12. Документация и журнал

- `README.md` — публичное поведение: страницы, вход, демо-данные, проверка сложного места в UI.
- `WORKLOG.md`, `PROMPTS.md` — по мере работы.

### 13. Docker

- Проверить, что `frontend/Dockerfile` собирает SPA (tsc + vite build) и nginx раздаёт с
  fallback на `index.html` и proxy `/api`. Запустить `docker compose up --build`, проверить
  страницы.

## Проектные решения

- **Стили**: единый `src/styles.css` с CSS-переменными и классами компонентов; без UI-фреймворков
  (соблюдаем «лёгкость» скелета, минимум зависимостей).
- **Валидация границы**: Zod-схемы в `src/types/api.schemas.ts`; `apiFetch` принимает
  `schema` и парсит ответ (`safeParse` → `internal_error`/`invalid_response` при несоответствии).
- **Провайдер токена**: клиент читает токен через `getAccessToken()`/`onUnauthorized` из модуля
  `api/auth-bridge`, который связывается с auth-store (избегаем цикла client ↔ store).
- **Идемпотентность**: ключ живёт в локальном state формы; хук `useOperationForm` инкапсулирует
  жизненный цикл (generate/reset/keep-on-409) — тестируемо.
- **Роутинг**: `react-router` v7 (уже в зависимостях, `react-router-dom` не нужен).
- **Query keys**: `['products', filters]`, `['product', id]`, `['product-operations', id, filters]`,
  `['operations', filters]`, `['categories', filters]`, `['dashboard','summary'|'top-issued'|'activity', params]`.
- **Формы**: RHF + `zodResolver`, схемы валидации рядом с формами.
- **Роли**: `useAuthStore` даёт `user.role`; guard'ы (`ProtectedRoute`/`RoleRoute`) + рендер
  навигации и кнопок по роли.

## Шаги (todo)

1. Зависимости: `react-hook-form`, `@hookform/resolvers`, тестовые (`@testing-library/*`, `jsdom`),
   `vitest.config.ts` + setup.
2. HTTP-клиент: провайдер токена, refresh-на-401 + retry, `AbortSignal`, Zod-валидация границы.
3. Zod-схемы (`types/api.schemas.ts`) и дополнение `endpoints.ts` недостающими параметрами.
4. Auth-store: персистентность, `login`/`logout`/`refresh`, `isInitializing`; бутстрап `/auth/me`.
5. UI-каркас: `styles.css`, компоненты (`Table`, `Modal`, `Badge`, `Pagination`, `Button`,
   `Input`/`Select`/`Field`, `Spinner`, `Toast`, `EmptyState`, `ConfirmDialog`), `Layout`+`Sidebar`.
6. Роутинг + providers: `QueryClient`, `ProtectedRoute`, `RoleRoute`, маршруты всех страниц.
7. Hooks (query/mutation) по всем ресурсам + инвалидация кэша.
8. Страница `/login` (RHF + Zod, обработка ошибок).
9. Каталог `/` (фильтры, таблица, пагинация, действия admin, переход в карточку).
10. Карточка `/products/:id` (остаток, totals, кнопки операций, журнал с фильтром/пагинацией).
11. Формы товара `/products/new`, `/products/:id/edit` (admin).
12. Форма операции (модальная, идемпотентность, двойной клик, 409-детали).
13. Категории `/categories` (admin, CRUD-модалки, `category_in_use`).
14. Глобальный журнал `/operations` (фильтры тип/товар/пользователь/период, пагинация).
15. Дашборд `/dashboard` (summary, top-issued, activity).
16. Тесты: unit (auth-store, client) + компонентные (форма операции, карточка по роли).
17. Прогон всех команд `build`/`start`/`dev`/`test`/`lint`/`typecheck`; фиксы.
18. Проверка Docker: `docker compose up --build`, smoke-проверка страниц.
19. Обновить `README.md`, `WORKLOG.md`, `PROMPTS.md`.

## Definition of Done

- Все страницы из `specs/03-frontend.md` реализованы и соответствуют контрактам `specs/02-api.md`.
- Роли (admin/employee) соблюдены в навигации, маршрутах и кнопках операций.
- UX идемпотентности (ключ на форму, защита от двойного клика, поведение при 409) реализован.
- Обработка ошибок с toast'ами и прозрачным refresh на 401.
- Команды `pnpm build`, `pnpm start`, `pnpm dev`, `pnpm test`, `pnpm lint`, `pnpm typecheck` — зелёные.
- Фронтенд поднимается в Docker (`docker compose up --build`) и работает.
- Обновлены README / WORKLOG / PROMPTS.

## Вне рамок TASK4

- Изменения бэкенда (API уже реализован и соответствует контракту).
- GitHub Actions CI (упомянут в `specs/05-nfr.md`) — отдельная задача.
