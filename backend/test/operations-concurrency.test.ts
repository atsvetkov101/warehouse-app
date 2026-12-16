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

describe('Concurrency (T3)', () => {
  let app: INestApplication;
  let sequelize: Sequelize;
  let employeeToken: string;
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
    warehouseId = await createWarehouse(sequelize, { name: 'Основной', code: 'MAIN' });
  });

  it('двое одновременно выдают последнюю единицу со склада: один 201, второй 409', async () => {
    const categoryId = await createCategory(sequelize, 'Крепёж');
    const productId = await createProduct(sequelize, {
      name: 'Винт',
      categoryId,
      warehouseId,
      initialStock: 1,
    });

    const issue = (recipient: string) =>
      request(app.getHttpServer())
        .post('/api/operations/issue')
        .set('Authorization', `Bearer ${employeeToken}`)
        .set('Idempotency-Key', randomUUID())
        .send({ productId, warehouseId, quantity: 1, recipientName: recipient });

    const [a, b] = await Promise.all([issue('Поток A'), issue('Поток B')]);
    const statuses = [a.status, b.status].sort((x, y) => x - y);

    expect(statuses).toEqual([201, 409]);
    const rejected = a.status === 409 ? a : b;
    expect(rejected.body.error).toBe('insufficient_stock');
    expect(rejected.body.details).toMatchObject({ available: 0, requested: 1, warehouseId });

    expect(await getStock(sequelize, productId, warehouseId)).toBe(0);
    const rows = await sequelize.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM "operations" WHERE "product_id" = :id`,
      { replacements: { id: productId }, type: QueryTypes.SELECT },
    );
    expect(Number(rows[0]?.count ?? 0)).toBe(1);
  });
});
