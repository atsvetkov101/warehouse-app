import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // SWC нужен, чтобы Vitest эмитил metadata декораторов (design:paramtypes) —
  // иначе NestJS DI не может разрешить зависимости по типам конструктора.
  // Задаётся на корневом уровне; проекты наследуют его через `extends: true`.
  plugins: [swc.vite()],
  test: {
    // Интеграционные тесты работают с одной БД, поэтому файлы выполняются
    // последовательно. `fileParallelism` — корневая опция (не проектная).
    fileParallelism: false,
    // Два независимых проекта:
    //  - unit        — чистые unit-тесты, БД не требуется;
    //  - integration — интеграционные тесты, требуют PostgreSQL (globalSetup).
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['src/**/*.spec.ts'],
          environment: 'node',
        },
      },
      {
        extends: true,
        test: {
          name: 'integration',
          include: ['test/**/*.test.ts'],
          environment: 'node',
          testTimeout: 30000,
          hookTimeout: 60000,
          globalSetup: ['./test/global-setup.ts'],
          setupFiles: ['./test/setup-env.ts'],
        },
      },
    ],
  },
});
