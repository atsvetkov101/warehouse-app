/** Определяет нарушение UNIQUE-ограничения Sequelize (последний барьер). */
export function isUniqueConstraintError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const name = (error as { name?: string }).name;
  return name === 'SequelizeUniqueConstraintError';
}

/** Определяет нарушение FK-ограничения Sequelize. */
export function isForeignKeyConstraintError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const name = (error as { name?: string }).name;
  return name === 'SequelizeForeignKeyConstraintError';
}
