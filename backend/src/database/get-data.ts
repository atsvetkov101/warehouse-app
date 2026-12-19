import { createSequelize, resolveDatabaseUrl } from './connection';
import { generateDataDump } from './db-dump';

/**
 * CLI: сохраняет данные БД `warehouse` в Markdown-файл.
 * Использование: `get-data <output-file.md>` (путь можно передать аргументом).
 */
async function main(): Promise<void> {
  const outputPath = process.argv.slice(2).find((argument) => !argument.startsWith('-'));
  if (!outputPath) {
    console.error('Использование: get-data <output-file.md>');
    process.exitCode = 1;
    return;
  }

  const sequelize = createSequelize(resolveDatabaseUrl());
  try {
    await sequelize.authenticate();
    const result = await generateDataDump(sequelize, outputPath);
    console.log(
      `Данные БД сохранены: ${result.filePath} (таблиц: ${result.tableCount}, строк: ${result.rowCount})`,
    );
  } finally {
    await sequelize.close();
  }
}

void main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Не удалось сохранить данные БД: ${message}`);
  process.exitCode = 1;
});
