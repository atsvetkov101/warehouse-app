import { QueryInterface, QueryTypes, Transaction } from 'sequelize';

const ADMIN_ID = 'b0000000-0000-4000-8000-000000000001';
const EMPLOYEE1_ID = 'b0000000-0000-4000-8000-000000000002';
const EMPLOYEE2_ID = 'b0000000-0000-4000-8000-000000000003';

type WarehouseCode = 'MAIN' | 'RES' | 'SHOP';
type OperationTypeSeed = 'issue' | 'return' | 'restock' | 'transfer';

type OperationSeed = {
  readonly index: number;
  readonly type: OperationTypeSeed;
  readonly productIndex: number;
  readonly userId: string;
  readonly warehouseCode: WarehouseCode;
  readonly targetWarehouseCode?: WarehouseCode;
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
    warehouseCode: 'MAIN',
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
    warehouseCode: 'MAIN',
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
    warehouseCode: 'MAIN',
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
    warehouseCode: 'MAIN',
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
    warehouseCode: 'MAIN',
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
    warehouseCode: 'MAIN',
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
    warehouseCode: 'MAIN',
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
    warehouseCode: 'MAIN',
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
    warehouseCode: 'MAIN',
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
    warehouseCode: 'MAIN',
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
    warehouseCode: 'MAIN',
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
    warehouseCode: 'MAIN',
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
    warehouseCode: 'MAIN',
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
    warehouseCode: 'MAIN',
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
    warehouseCode: 'MAIN',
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
    warehouseCode: 'MAIN',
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
    warehouseCode: 'MAIN',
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
    warehouseCode: 'MAIN',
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
    warehouseCode: 'MAIN',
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
    warehouseCode: 'MAIN',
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
    warehouseCode: 'MAIN',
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
    warehouseCode: 'MAIN',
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
    warehouseCode: 'MAIN',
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
    warehouseCode: 'MAIN',
    quantity: 2,
    recipientName: 'Богданов Б.Б.',
    comment: 'Заказ №1008',
    hoursAgo: 2,
  },
  {
    index: 25,
    type: 'transfer',
    productIndex: 1,
    userId: EMPLOYEE1_ID,
    warehouseCode: 'MAIN',
    targetWarehouseCode: 'RES',
    quantity: 5,
    recipientName: null,
    comment: 'Пополнение резерва',
    hoursAgo: 10,
  },
  {
    index: 26,
    type: 'transfer',
    productIndex: 4,
    userId: EMPLOYEE2_ID,
    warehouseCode: 'MAIN',
    targetWarehouseCode: 'SHOP',
    quantity: 10,
    recipientName: null,
    comment: 'Отгрузка в розницу',
    hoursAgo: 8,
  },
  {
    index: 27,
    type: 'transfer',
    productIndex: 7,
    userId: EMPLOYEE1_ID,
    warehouseCode: 'MAIN',
    targetWarehouseCode: 'RES',
    quantity: 3,
    recipientName: null,
    comment: null,
    hoursAgo: 5,
  },
  {
    index: 28,
    type: 'transfer',
    productIndex: 10,
    userId: EMPLOYEE2_ID,
    warehouseCode: 'MAIN',
    targetWarehouseCode: 'SHOP',
    quantity: 8,
    recipientName: null,
    comment: 'Пополнение витрины',
    hoursAgo: 3,
  },
];

function operationId(index: number): string {
  return `c0000000-0000-4000-8000-${index.toString(16).padStart(12, '0')}`;
}

function idempotencyKey(index: number): string {
  return `d0000000-0000-4000-8000-${index.toString(16).padStart(12, '0')}`;
}

async function resolveWarehouses(queryInterface: QueryInterface): Promise<Map<string, string>> {
  const rows = await queryInterface.sequelize.query<{ id: string; code: string }>(
    `SELECT "id", "code" FROM "warehouses"`,
    { type: QueryTypes.SELECT },
  );
  return new Map(rows.map((row) => [row.code, row.id]));
}

async function ensureStockRow(
  queryInterface: QueryInterface,
  product: string,
  warehouse: string,
  transaction: Transaction,
): Promise<void> {
  await queryInterface.sequelize.query(
    `INSERT INTO "stocks" ("id", "product_id", "warehouse_id", "quantity", "initial_quantity")
     VALUES (gen_random_uuid(), :product, :warehouse, 0, 0)
     ON CONFLICT ("product_id", "warehouse_id") DO NOTHING`,
    { replacements: { product, warehouse }, transaction },
  );
}

async function readStock(
  queryInterface: QueryInterface,
  product: string,
  warehouse: string,
  transaction: Transaction,
): Promise<number | null> {
  const rows = await queryInterface.sequelize.query<{ quantity: number }>(
    `SELECT "quantity" FROM "stocks"
     WHERE "product_id" = :product AND "warehouse_id" = :warehouse FOR UPDATE`,
    { replacements: { product, warehouse }, type: QueryTypes.SELECT, transaction },
  );
  return rows[0]?.quantity ?? null;
}

async function addStock(
  queryInterface: QueryInterface,
  product: string,
  warehouse: string,
  delta: number,
  transaction: Transaction,
): Promise<void> {
  await queryInterface.sequelize.query(
    `UPDATE "stocks" SET "quantity" = "quantity" + :delta, "updated_at" = now()
     WHERE "product_id" = :product AND "warehouse_id" = :warehouse`,
    { replacements: { delta, product, warehouse }, transaction },
  );
}

export async function up(queryInterface: QueryInterface): Promise<void> {
  const { sequelize } = queryInterface;
  const warehouses = await resolveWarehouses(queryInterface);

  for (const seed of OPERATION_SEEDS) {
    const key = idempotencyKey(seed.index);
    const existing = await sequelize.query<{ id: string }>(
      `SELECT "id" FROM "operations" WHERE "idempotency_key" = :key LIMIT 1`,
      { replacements: { key }, type: QueryTypes.SELECT },
    );
    if (existing.length > 0) {
      continue;
    }

    const sourceId = warehouses.get(seed.warehouseCode);
    const targetId = seed.targetWarehouseCode
      ? warehouses.get(seed.targetWarehouseCode)
      : undefined;
    if (!sourceId || (seed.type === 'transfer' && !targetId)) {
      continue;
    }

    const pid = productId(seed.productIndex);

    await sequelize.transaction(async (transaction) => {
      const productExists = await sequelize.query<{ id: string }>(
        `SELECT "id" FROM "products" WHERE "id" = :id`,
        { replacements: { id: pid }, type: QueryTypes.SELECT, transaction },
      );
      if (productExists.length === 0) {
        return;
      }

      await ensureStockRow(queryInterface, pid, sourceId, transaction);
      const available = (await readStock(queryInterface, pid, sourceId, transaction)) ?? 0;

      if ((seed.type === 'issue' || seed.type === 'transfer') && available < seed.quantity) {
        // Не нарушаем BR-1/BR-3: пропускаем операцию, если остатка не хватает.
        return;
      }

      if (seed.type === 'transfer' && targetId) {
        await ensureStockRow(queryInterface, pid, targetId, transaction);
      }

      const sourceDelta =
        seed.type === 'issue' || seed.type === 'transfer' ? -seed.quantity : seed.quantity;
      await addStock(queryInterface, pid, sourceId, sourceDelta, transaction);
      if (seed.type === 'transfer' && targetId) {
        await addStock(queryInterface, pid, targetId, seed.quantity, transaction);
      }

      const createdAt = new Date(Date.now() - seed.hoursAgo * 3600 * 1000);
      await sequelize.query(
        `INSERT INTO "operations"
           ("id", "idempotency_key", "type", "product_id", "user_id", "warehouse_id", "target_warehouse_id", "recipient_name", "quantity", "comment", "created_at")
         VALUES (:id, :key, :type, :productId, :userId, :warehouseId, :targetWarehouseId, :recipientName, :quantity, :comment, :createdAt)`,
        {
          replacements: {
            id: operationId(seed.index),
            key,
            type: seed.type,
            productId: pid,
            userId: seed.userId,
            warehouseId: sourceId,
            targetWarehouseId: seed.type === 'transfer' ? (targetId ?? null) : null,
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
