# План: исправление сборки frontend в Docker

## Проблема

`docker compose up --build` падает на шаге frontend:

```
RUN pnpm --filter @warehouse/frontend build
Error: Cannot find module '/app/frontend/node_modules/typescript/bin/tsc'
```

## Причина

В корне репозитория **отсутствует `.dockerignore`**, поэтому в контекст сборки
попадает хостовый `frontend/node_modules`. На Windows pnpm создаёт там
**junction'ы с абсолютными путями**, например:

```
frontend/node_modules/typescript -> C:\gh\warehouse-app\node_modules\.pnpm\typescript@5.9.3\node_modules\typescript
```

Шаг `COPY frontend/ frontend/` копирует этот каталог поверх pnpm-дерева,
установленного внутри контейнера (`pnpm install --frozen-lockfile`), и подменяет
корректные Linux-симлинки нерабочими абсолютными ссылками. В результате
`node_modules/.bin/tsc` ведёт в несуществующий путь и сборка падает.

Backend-сборка при этом проходит, потому что `nest build` резолвит TypeScript из
`@nestjs/cli`, а не через корневой junction `node_modules/typescript`.

## Изменения

1. **`.dockerignore`** (новый, корень): исключить `node_modules`, `**/node_modules`,
   `dist`, `coverage`, `.git`, `.env`, логи, `temp`. Хостовые зависимости больше
   не копируются — остаётся корректное дерево, установленное в образе.
2. **`frontend/Dockerfile`**, **`backend/Dockerfile`**: до `pnpm install` копировать
   `package.json` обоих workspace-пакетов (backend + frontend) — канонический
   паттерн pnpm-воркспейса, гарантирует согласованность с `pnpm-lock.yaml`
   при `--frozen-lockfile`.

## Проверка

- `docker compose build` (или `docker compose up --build`) — оба образа собираются.
- `pnpm --filter @warehouse/frontend build` внутри образа находит `tsc`.
