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

describe('Idempotency (T4)', () => {
  let app: INestApplication;
  let sequelize: Sequelize;
  let employeeToken: string;
  let productId: string;
  let warehouseId: string;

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
    const categoryId = await createCategory(sequelize, 'Крепёж');
    warehouseId = await createWarehouse(sequelize, { name: 'Основной', code: 'MAIN' });
    productId = await createProduct(sequelize, {
      name: 'Винт',
      categoryId,
      warehouseId,
      initialStock: 10,
    });
  });

  it('повтор запроса с тем же Idempotency-Key не создаёт вторую выдачу', async () => {
    const key = randomUUID();
    const body = { productId, warehouseId, quantity: 3, recipientName: 'Иванов И.И.' };

    const first = await request(app.getHttpServer())
      .post('/api/operations/issue')
      .set('Authorization', `Bearer ${employeeToken}`)
      .set('Idempotency-Key', key)
      .send(body);
    expect(first.status).toBe(201);

    const second = await request(app.getHttpServer())
      .post('/api/operations/issue')
      .set('Authorization', `Bearer ${employeeToken}`)
      .set('Idempotency-Key', key)
      .send(body);
    expect(second.status).toBe(200);
    expect(second.body.id).toBe(first.body.id);
    expect(second.body.idempotencyKey).toBe(key);

    expect(await countOperations(sequelize, productId)).toBe(1);
    expect(await getStock(sequelize, productId, warehouseId)).toBe(7);
  });

  it('422 validation_failed без заголовка Idempotency-Key', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/operations/issue')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ productId, warehouseId, quantity: 1, recipientName: 'Иванов' });
    expect(res.status).toBe(422);
    expect(res.body.error).toBe('validation_failed');
  });

  it('422 validation_failed для issue без recipientName', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/operations/issue')
      .set('Authorization', `Bearer ${employeeToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ productId, warehouseId, quantity: 1 });
    expect(res.status).toBe(422);
    expect(res.body.error).toBe('validation_failed');
  });
});
