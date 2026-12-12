# WORKLOG.md

Журнал завершённых пунктов плана.

## TASK1 — Аналитическая проработка (спецификация в `specs/`)

### Завершено

- [x] Создан план `plans/TASK1-analytics-plan.md`.
- [x] `specs/01-domain.md` — доменные сущности (Role, User, Category, Product, Operation),
      связи, бизнес-правила BR-1…BR-7, инварианты (БД + приложение),
      проверки в коде C1–C16, проверки тестами T1–T5,
      модель поведения сложного места, жизненный цикл остатка.
      - Явная сущность **Role** (не enum), связь `Role 1—N User`.
      - Тип операции `restock` (дозагрузка, только admin); BR-2 расширен на +Σ(restock).
      - Инварианты не вычисляются по БД, а сохраняются механизмами;
        по БД только проверяются (тесты/агрегаты).
- [x] Промты зафиксированы в `PROMPTS.md`.

- [x] `specs/02-api.md` — REST контракты: auth (JWT login/refresh/me), categories,
      products (поиск/фильтры/карточка), operations (issue/return/restock + Idempotency-Key),
      журнал, dashboard, матрица ролей, единый формат ошибок с machine codes.
- [x] `specs/03-frontend.md` — React + Vite + TanStack Query + Zustand + React Router;
      страницы; UX идемпотентности (key на форму, защита от двойного клика);
      обработка ошибок; тестирование фронтенда.
- [x] `specs/04-database.md` — PostgreSQL 16: схема с constraints/индексами,
      транзакция операции (FOR UPDATE + идемпотентность), миграции, сидеры, персистентность.
- [x] `specs/05-nfr.md` — docker compose, Swagger, тесты (T1–T5), CI GitHub Actions,
      безопасность, производительность, DoD.
- [x] `specs/README.md` — оглавление + таблица решений «сложного места».
- [x] Обновлён корневой `README.md` — ссылка на спецификацию.

### Итог TASK1
Спецификация в `specs/` завершена (5 файлов + оглавление). Готово к этапу skeleton
(`tasks/TASK2-skeleton.md`).
