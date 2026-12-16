import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { QueryTypes } from 'sequelize';
import type { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  ROLE_ADMIN_ID,
  createCategory,
  createProduct,
  createTestApp,
  createUser,
  createWarehouse,
  getSequelize,
  loginAs,
  resetData,
  seedRoles,
} from './helpers';

type StockRow = { warehouse_id: string; quantity: number; initial_quantity: number };
type OperationRow = {
  type: string;
  quantity: number;
  warehouse_id: string;
  target_warehouse_id: string | null;
};

describe('Stock consistency (T1, T2, BR-2)', () => {
  let app: INestApplication;
  let sequelize: Sequelize;
  let adminToken: string;
  let w1: string;
  let w2: string;
  let productId: string;

  beforeAll(async () => {
    app = await createTestApp();
    sequelize = getSequelize(app);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetData(sequelize);
    await seedRoles(sequelize);
    await createUser(sequelize, { username: 'admin', password: 'admin123', roleId: ROLE_ADMIN_ID });
    adminToken = await loginAs(app, 'admin', 'admin123');
    w1 = await createWarehouse(sequelize, { name: 'Основной', code: 'MAIN' });
    w2 = await createWarehouse(sequelize, { name: 'Резервный', code: 'RES' });
    const categoryId = await createCategory(sequelize, 'Крепёж');
    productId = await createProduct(sequelize, {
      name: 'Винт',
      categoryId,
      warehouseId: w1,
      initialStock: 100,
    });
  });

  const run = (path: string, body: Record<string, unknown>) =>
    request(app.getHttpServer())
      .post(`/api/operations/${path}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', randomUUID())
      .send(body);

  /** Ожидаемый остаток пары по формуле BR-2 из журнала операций. */
  function expectedFor(warehouse: string, initial: number, operations: OperationRow[]): number {
    let quantity = initial;
    for (const op of operations) {
      if (op.type === 'issue' && op.warehouse_id === warehouse) quantity -= op.quantity;
      else if (op.type === 'return' && op.warehouse_id === warehouse) quantity += op.quantity;
      else if (op.type === 'restock' && op.warehouse_id === warehouse) quantity += op.quantity;
      else if (op.type === 'transfer') {
        if (op.warehouse_id === warehouse) quantity -= op.quantity;
        if (op.target_warehouse_id === warehouse) quantity += op.quantity;
      }
    }
    return quantity;
  }

  it('остаток по каждому складу сходится с журналом после серии операций', async () => {
    expect(
      (await run('issue', { productId, warehouseId: w1, quantity: 30, recipientName: 'Иванов' }))
        .status,
    ).toBe(201);
    expect((await run('return', { productId, warehouseId: w1, quantity: 10 })).status).toBe(201);
    expect((await run('restock', { productId, warehouseId: w1, quantity: 50 })).status).toBe(201);
    expect(
      (await run('transfer', { productId, warehouseId: w1, targetWarehouseId: w2, quantity: 40 }))
        .status,
    ).toBe(201);
    expect(
      (await run('issue', { productId, warehouseId: w2, quantity: 5, recipientName: 'Петров' }))
        .status,
    ).toBe(201);
    expect(
      (await run('transfer', { productId, warehouseId: w2, targetWarehouseId: w1, quantity: 20 }))
        .status,
    ).toBe(201);

    const stocks = await sequelize.query<StockRow>(
      `SELECT "warehouse_id", "quantity", "initial_quantity" FROM "stocks" WHERE "product_id" = :id`,
      { replacements: { id: productId }, type: QueryTypes.SELECT },
    );
    const operations = await sequelize.query<OperationRow>(
      `SELECT "type", "quantity", "warehouse_id", "target_warehouse_id" FROM "operations" WHERE "product_id" = :id`,
      { replacements: { id: productId }, type: QueryTypes.SELECT },
    );

    expect(stocks.length).toBeGreaterThanOrEqual(2);
    for (const stock of stocks) {
      const expected = expectedFor(stock.warehouse_id, stock.initial_quantity, operations);
      expect(stock.quantity).toBe(expected);
      expect(stock.quantity).toBeGreaterThanOrEqual(0);
    }

    const w1Stock = stocks.find((s) => s.warehouse_id === w1);
    const w2Stock = stocks.find((s) => s.warehouse_id === w2);
    expect(w1Stock?.quantity).toBe(110);
    expect(w2Stock?.quantity).toBe(15);

    const total = stocks.reduce((sum, stock) => sum + stock.quantity, 0);
    expect(total).toBe(125);
  });
});
