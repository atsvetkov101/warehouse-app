// lint-staged: запускает ESLint с автоисправлением только по staged-файлам.
// Команды выполняются в каталоге соответствующего пакета (pnpm --filter ... exec),
// чтобы корректно подхватывался его собственный eslint.config.js.
const path = require('node:path');

/**
 * Формирует команду `eslint --fix` для пакета монорепозитория.
 *
 * @param {string} filter имя пакета в pnpm-workspace
 * @param {string} dir каталог пакета относительно корня репозитория
 * @returns {(files: string[]) => string} фабрика команды для lint-staged
 */
const eslintFix = (filter, dir) => (files) => {
  const relativeFiles = files.map((file) => JSON.stringify(path.relative(dir, file))).join(' ');
  return `pnpm --filter ${filter} exec eslint --fix ${relativeFiles}`;
};

module.exports = {
  'backend/**/*.ts': eslintFix('@warehouse/backend', 'backend'),
  'frontend/**/*.{ts,tsx}': eslintFix('@warehouse/frontend', 'frontend'),
};
