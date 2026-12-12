FROM node:24-alpine AS build
WORKDIR /app
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN corepack enable && pnpm install --frozen-lockfile
COPY backend/ backend/
RUN pnpm --filter @warehouse/backend build

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/backend/node_modules ./backend/node_modules
COPY --from=build /app/backend/dist ./backend/dist
COPY backend/package.json backend/
COPY pnpm-workspace.yaml package.json ./
EXPOSE 3000
CMD ["node", "backend/dist/main.js"]
