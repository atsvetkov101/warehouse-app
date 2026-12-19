import { createSequelize, resolveDatabaseUrl } from './connection';
import { generateStructureDump } from './db-dump';

/**
 * CLI: сохраняет структуру БД `warehouse` в Markdown-файл.
 * Использование: `get-structure <output-file.md>` (путь можно передать аргументом).
 */
async function main(): Promise<void> {
  const outputPath = process.argv.slice(2).find((argument) => !argument.startsWith('-'));
  if (!outputPath) {
    console.error('Использование: get-structure <output-file.md>');
    process.exitCode = 1;
    return;
  }

  const sequelize = createSequelize(resolveDatabaseUrl());
  try {
    await sequelize.authenticate();
    const result = await generateStructureDump(sequelize, outputPath);
    console.log(`Структура БД сохранена: ${result.filePath} (таблиц: ${result.tableCount})`);
  } finally {
    await sequelize.close();
  }
}

void main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Не удалось сохранить структуру БД: ${message}`);
  process.exitCode = 1;
});
