import { QueryInterface, QueryTypes } from 'sequelize';

const ADMIN_ID = 'b0000000-0000-4000-8000-000000000001';
const EMPLOYEE1_ID = 'b0000000-0000-4000-8000-000000000002';
const EMPLOYEE2_ID = 'b0000000-0000-4000-8000-000000000003';

type OperationTypeSeed = 'issue' | 'return' | 'restock';

type OperationSeed = {
  readonly index: number;
  readonly type: OperationTypeSeed;
  readonly productIndex: number;
  readonly userId: string;
  readonly quantity: number;
  readonly recipientName: string | null;
  readonly comment: string | null;
  readonly hoursAgo: number;
};

/** Детерминированный UUID позиции (должен совпадать с сидером товаров). */
function productId(index: number): string {
  return `a0000000-0000-4000-8000-${index.toString(16).padStart(12, '0')}`;
}

const OPERATION_SEEDS: readonly OperationSeed[] = [
  {
    index: 1,
    type: 'restock',
    productIndex: 1,
    userId: ADMIN_ID,
    quantity: 20,
    recipientName: 'Поставщик ООО «Метизы»',
    comment: 'Первичное поступление',
    hoursAgo: 200,
  },
  {
    index: 2,
    type: 'issue',
    productIndex: 1,
    userId: EMPLOYEE1_ID,
    quantity: 4,
    recipientName: 'Иванов И.И.',
    comment: 'Заказ №1001',
    hoursAgo: 190,
  },
  {
    index: 3,
    type: 'issue',
    productIndex: 2,
    userId: EMPLOYEE2_ID,
    quantity: 3,
    recipientName: 'Петров П.П.',
    comment: 'Заказ №1002',
    hoursAgo: 180,
  },
  {
    index: 4,
    type: 'issue',
    productIndex: 3,
    userId: EMPLOYEE1_ID,
    quantity: 2,
    recipientName: 'Сидоров С.С.',
    comment: null,
    hoursAgo: 170,
  },
  {
    index: 5,
    type: 'return',
    productIndex: 2,
    userId: EMPLOYEE2_ID,
    quantity: 1,
    recipientName: 'Петров П.П.',
    comment: 'Возврат брака',
    hoursAgo: 160,
  },
  {
    index: 6,
    type: 'restock',
    productIndex: 4,
    userId: ADMIN_ID,
    quantity: 30,
    recipientName: 'Поставщик ООО «КабельТорг»',
    comment: null,
    hoursAgo: 150,
  },
  {
    index: 7,
    type: 'issue',
    productIndex: 4,
    userId: EMPLOYEE1_ID,
    quantity: 5,
    recipientName: 'Кузнецов К.К.',
    comment: 'Заказ №1003',
    hoursAgo: 140,
  },
  {
    index: 8,
    type: 'issue',
    productIndex: 5,
    userId: EMPLOYEE2_ID,
    quantity: 1,
    recipientName: 'Морозов М.М.',
    comment: null,
    hoursAgo: 130,
  },
  {
    index: 9,
    type: 'issue',
    productIndex: 6,
    userId: EMPLOYEE1_ID,
    quantity: 2,
    recipientName: 'Волков В.В.',
    comment: 'Срочно',
    hoursAgo: 120,
  },
  {
    index: 10,
    type: 'return',
    productIndex: 6,
    userId: EMPLOYEE1_ID,
    quantity: 1,
    recipientName: 'Волков В.В.',
    comment: 'Не подошло',
    hoursAgo: 110,
  },
  {
    index: 11,
    type: 'restock',
    productIndex: 7,
    userId: ADMIN_ID,
    quantity: 15,
    recipientName: 'Поставщик ООО «Стройснаб»',
    comment: null,
    hoursAgo: 100,
  },
  {
    index: 12,
    type: 'issue',
    productIndex: 7,
    userId: EMPLOYEE2_ID,
    quantity: 3,
    recipientName: 'Соколов С.С.',
    comment: 'Заказ №1004',
    hoursAgo: 90,
  },
  {
    index: 13,
    type: 'issue',
    productIndex: 8,
    userId: EMPLOYEE1_ID,
    quantity: 2,
    recipientName: 'Лебедев Л.Л.',
    comment: null,
    hoursAgo: 80,
  },
  {
    index: 14,
    type: 'issue',
    productIndex: 9,
    userId: EMPLOYEE2_ID,
    quantity: 1,
    recipientName: 'Новиков Н.Н.',
    comment: null,
    hoursAgo: 70,
  },
  {
    index: 15,
    type: 'restock',
    productIndex: 10,
    userId: ADMIN_ID,
    quantity: 25,
    recipientName: 'Поставщик ООО «ИнструментПлюс»',
    comment: null,
    hoursAgo: 60,
  },
  {
    index: 16,
    type: 'issue',
    productIndex: 10,
    userId: EMPLOYEE1_ID,
    quantity: 4,
    recipientName: 'Фёдоров Ф.Ф.',
    comment: 'Заказ №1005',
    hoursAgo: 50,
  },
  {
    index: 17,
    type: 'issue',
    productIndex: 11,
    userId: EMPLOYEE2_ID,
    quantity: 2,
    recipientName: 'Егоров Е.Е.',
    comment: null,
    hoursAgo: 40,
  },
  {
    index: 18,
    type: 'return',
    productIndex: 11,
    userId: EMPLOYEE2_ID,
    quantity: 1,
    recipientName: 'Егоров Е.Е.',
    comment: null,
    hoursAgo: 36,
  },
  {
    index: 19,
    type: 'issue',
    productIndex: 12,
    userId: EMPLOYEE1_ID,
    quantity: 3,
    recipientName: 'Павлов П.П.',
    comment: 'Заказ №1006',
    hoursAgo: 30,
  },
  {
    index: 20,
    type: 'issue',
    productIndex: 13,
    userId: EMPLOYEE2_ID,
    quantity: 2,
    recipientName: 'Семёнов С.С.',
    comment: null,
    hoursAgo: 24,
  },
  {
    index: 21,
    type: 'restock',
    productIndex: 14,
    userId: ADMIN_ID,
    quantity: 12,
    recipientName: 'Поставщик ООО «Метизы»',
    comment: null,
    hoursAgo: 20,
  },
  {
    index: 22,
    type: 'issue',
    productIndex: 14,
    userId: EMPLOYEE1_ID,
    quantity: 2,
    recipientName: 'Голубев Г.Г.',
    comment: 'Заказ №1007',
    hoursAgo: 12,
  },
  {
    index: 23,
    type: 'issue',
    productIndex: 15,
    userId: EMPLOYEE2_ID,
    quantity: 1,
    recipientName: 'Виноградов В.В.',
    comment: null,
    hoursAgo: 6,
  },
  {
    index: 24,
    type: 'issue',
    productIndex: 16,
    userId: EMPLOYEE1_ID,
    quantity: 2,
    recipientName: 'Богданов Б.Б.',
    comment: 'Заказ №1008',
    hoursAgo: 2,
  },
];

function operationId(index: number): string {
  return `c0000000-0000-4000-8000-${index.toString(16).padStart(12, '0')}`;
}

function idempotencyKey(index: number): string {
  return `d0000000-0000-4000-8000-${index.toString(16).padStart(12, '0')}`;
}

export async function up(queryInterface: QueryInterface): Promise<void> {
  const { sequelize } = queryInterface;

  for (const seed of OPERATION_SEEDS) {
    const key = idempotencyKey(seed.index);
    const existing = await sequelize.query<{ id: string }>(
      `SELECT "id" FROM "operations" WHERE "idempotency_key" = :key LIMIT 1`,
      { replacements: { key }, type: QueryTypes.SELECT },
    );
    if (existing.length > 0) {
      continue;
    }

    const pid = productId(seed.productIndex);

    await sequelize.transaction(async (transaction) => {
      const rows = await sequelize.query<{ stock_count: number; is_active: boolean }>(
        `SELECT "stock_count", "is_active" FROM "products" WHERE "id" = :id FOR UPDATE`,
        { replacements: { id: pid }, type: QueryTypes.SELECT, transaction },
      );
      const product = rows[0];
      if (!product) {
        return;
      }
      if (seed.type === 'issue' && product.stock_count < seed.quantity) {
        // Не нарушаем BR-1/BR-3: пропускаем выдачу, если остатка не хватает.
        return;
      }

      const delta = seed.type === 'issue' ? -seed.quantity : seed.quantity;
      await sequelize.query(
        `UPDATE "products" SET "stock_count" = "stock_count" + :delta, "updated_at" = now() WHERE "id" = :id`,
        { replacements: { delta, id: pid }, transaction },
      );

      const createdAt = new Date(Date.now() - seed.hoursAgo * 3600 * 1000);
      await sequelize.query(
        `INSERT INTO "operations"
           ("id", "idempotency_key", "type", "product_id", "user_id", "recipient_name", "quantity", "comment", "created_at")
         VALUES (:id, :key, :type, :productId, :userId, :recipientName, :quantity, :comment, :createdAt)`,
        {
          replacements: {
            id: operationId(seed.index),
            key,
            type: seed.type,
            productId: pid,
            userId: seed.userId,
            recipientName: seed.recipientName,
            quantity: seed.quantity,
            comment: seed.comment,
            createdAt,
          },
          transaction,
        },
      );
    });
  }
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.query(
    `DELETE FROM "operations" WHERE "idempotency_key" LIKE 'd0000000-0000-4000-8000-%'`,
  );
}
