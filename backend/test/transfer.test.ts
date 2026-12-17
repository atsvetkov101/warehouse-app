import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { QueryTypes } from 'sequelize';
import type { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  ROLE_EMPLOYEE_ID,
  createCategory,
  createProduct,
  createTestApp,
  createUser,
  createWarehouse,
  getSequelize,
  getStock,
  loginAs,
  resetData,
  seedRoles,
} from './helpers';

async function countOperations(sequelize: Sequelize, productId: string): Promise<number> {
  const rows = await sequelize.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM "operations" WHERE "product_id" = :id`,
    { replacements: { id: productId }, type: QueryTypes.SELECT },
  );
  return Number(rows[0]?.count ?? 0);
}

describe('Transfer (T5, T6)', () => {
  let app: INestApplication;
  let sequelize: Sequelize;
  let employeeToken: string;
  let sourceId: string;
  let targetId: string;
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
    await createUser(sequelize, {
      username: 'employee1',
      password: 'emp123',
      roleId: ROLE_EMPLOYEE_ID,
    });
    employeeToken = await loginAs(app, 'employee1', 'emp123');
    sourceId = await createWarehouse(sequelize, { name: 'Основной', code: 'MAIN' });
    targetId = await createWarehouse(sequelize, { name: 'Резервный', code: 'RES' });
    const categoryId = await createCategory(sequelize, 'Крепёж');
    productId = await createProduct(sequelize, {
      name: 'Винт',
      categoryId,
      warehouseId: sourceId,
      initialStock: 100,
    });
  });

  const transfer = (target: string, quantity: number, key = randomUUID()) =>
    request(app.getHttpServer())
      .post('/api/operations/transfer')
      .set('Authorization', `Bearer ${employeeToken}`)
      .set('Idempotency-Key', key)
      .send({ productId, warehouseId: sourceId, targetWarehouseId: target, quantity });

  it('T5: перемещение сохраняет суммарное количество и меняет остатки складов', async () => {
    const res = await transfer(targetId, 40);

    expect(res.status).toBe(201);
    expect(res.body.type).toBe('transfer');
    expect(res.body.warehouse).toMatchObject({ id: sourceId, code: 'MAIN' });
    expect(res.body.targetWarehouse).toMatchObject({ id: targetId, code: 'RES' });

    expect(await getStock(sequelize, productId, sourceId)).toBe(60);
    expect(await getStock(sequelize, productId, targetId)).toBe(40);
    expect(await getStock(sequelize, productId)).toBe(100);
  });

  it('T6: при нехватке — 409 и ни одна строка stocks не изменилась', async () => {
    const res = await transfer(targetId, 1000);

    expect(res.status).toBe(409);
    expect(res.body.error).toBe('insufficient_stock');
    expect(res.body.details).toMatchObject({
      available: 100,
      requested: 1000,
      warehouseId: sourceId,
    });

    expect(await getStock(sequelize, productId, sourceId)).toBe(100);
    expect(await getStock(sequelize, productId, targetId)).toBe(0);
    expect(await countOperations(sequelize, productId)).toBe(0);

    const targetRows = await sequelize.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM "stocks" WHERE "product_id" = :id AND "warehouse_id" = :w`,
      { replacements: { id: productId, w: targetId }, type: QueryTypes.SELECT },
    );
    expect(Number(targetRows[0]?.count ?? 0)).toBe(0);
  });

  it('422 validation_failed, если источник и получатель совпадают', async () => {
    const res = await transfer(sourceId, 5);
    expect(res.status).toBe(422);
    expect(res.body.error).toBe('validation_failed');
  });

  it('404 not_found для несуществующего склада-получателя', async () => {
    const res = await transfer(randomUUID(), 5);
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('not_found');
  });

  it('идемпотентный повтор transfer не создаёт вторую операцию', async () => {
    const key = randomUUID();
    const first = await transfer(targetId, 10, key);
    expect(first.status).toBe(201);

    const second = await transfer(targetId, 10, key);
    expect(second.status).toBe(200);
    expect(second.body.id).toBe(first.body.id);

    expect(await countOperations(sequelize, productId)).toBe(1);
    expect(await getStock(sequelize, productId, sourceId)).toBe(90);
    expect(await getStock(sequelize, productId, targetId)).toBe(10);
  });

  it('конкурентные перемещения последней единицы: один 201, один 409', async () => {
    const fresh = await createProduct(sequelize, {
      name: 'Гайка',
      categoryId: await createCategory(sequelize, 'Крепёж 2'),
      warehouseId: sourceId,
      initialStock: 1,
    });

    const run = (key: string) =>
      request(app.getHttpServer())
        .post('/api/operations/transfer')
        .set('Authorization', `Bearer ${employeeToken}`)
        .set('Idempotency-Key', key)
        .send({
          productId: fresh,
          warehouseId: sourceId,
          targetWarehouseId: targetId,
          quantity: 1,
        });

    const [a, b] = await Promise.all([run(randomUUID()), run(randomUUID())]);
    const statuses = [a.status, b.status].sort((x, y) => x - y);
    expect(statuses).toEqual([201, 409]);

    expect(await getStock(sequelize, fresh, sourceId)).toBe(0);
    expect(await getStock(sequelize, fresh, targetId)).toBe(1);
    expect(await getStock(sequelize, fresh)).toBe(1);
  });
});
