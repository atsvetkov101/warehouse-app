import { QueryInterface } from 'sequelize';

const CATEGORY_IDS = [
  'e0000000-0000-4000-8000-000000000001',
  'e0000000-0000-4000-8000-000000000002',
  'e0000000-0000-4000-8000-000000000003',
  'e0000000-0000-4000-8000-000000000004',
  'e0000000-0000-4000-8000-000000000005',
  'e0000000-0000-4000-8000-000000000006',
] as const;

const UNITS = ['шт', 'кг', 'м', 'л', 'уп'] as const;
const BASE_NAMES = [
  'Винт',
  'Гайка',
  'Болт',
  'Шайба',
  'Кабель',
  'Молоток',
  'Изолента',
  'Линейка',
  'Каска',
  'Перчатки',
  'Проволока',
  'Сверло',
] as const;

const PRODUCT_COUNT = 54;

/** Детерминированный UUID позиции по её номеру (для идемпотентного сида). */
function productId(index: number): string {
  return `a0000000-0000-4000-8000-${index.toString(16).padStart(12, '0')}`;
}

export async function up(queryInterface: QueryInterface): Promise<void> {
  const { sequelize } = queryInterface;

  for (let n = 1; n <= PRODUCT_COUNT; n += 1) {
    const categoryId = CATEGORY_IDS[(n - 1) % CATEGORY_IDS.length];
    const unit = UNITS[(n - 1) % UNITS.length];
    const base = BASE_NAMES[(n - 1) % BASE_NAMES.length];
    const name = `${base} №${n}`;
    const sku = n % 2 === 0 ? `SKU-${String(n).padStart(4, '0')}` : null;
    const initialStock = (n * 7) % 91;

    // DO NOTHING: остаток уже мог быть изменён операциями (BR-2) — не сбрасываем его.
    await sequelize.query(
      `INSERT INTO "products" ("id", "name", "sku", "category_id", "unit", "stock_count", "initial_stock", "is_active")
       VALUES (:id, :name, :sku, :categoryId, :unit, :initialStock, :initialStock, true)
       ON CONFLICT ("id") DO NOTHING`,
      {
        replacements: {
          id: productId(n),
          name,
          sku,
          categoryId,
          unit,
          initialStock,
        },
      },
    );
  }
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.query(
    `DELETE FROM "products" WHERE "id" LIKE 'a0000000-0000-4000-8000-%'`,
  );
}
