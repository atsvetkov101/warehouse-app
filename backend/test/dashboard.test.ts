import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'crypto';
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

describe('Dashboard', () => {
  let app: INestApplication;
  let sequelize: Sequelize;
  let adminToken: string;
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
    await createUser(sequelize, { username: 'admin', password: 'admin123', roleId: ROLE_ADMIN_ID });
    adminToken = await loginAs(app, 'admin', 'admin123');
    warehouseId = await createWarehouse(sequelize, { name: 'Основной', code: 'MAIN' });
  });

  it('summary отражает товары, склады и операции по типам', async () => {
    const categoryId = await createCategory(sequelize, 'Крепёж');
    const productId = await createProduct(sequelize, {
      name: 'Винт',
      categoryId,
      warehouseId,
      initialStock: 10,
    });

    await request(app.getHttpServer())
      .post('/api/operations/issue')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ productId, warehouseId, quantity: 4, recipientName: 'Иванов' });

    const res = await request(app.getHttpServer())
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      totalProducts: 1,
      activeProducts: 1,
      totalWarehouses: 1,
      totalStockUnits: 6,
      outOfStock: 0,
    });
    expect(res.body.operationsByType).toMatchObject({
      issue: 1,
      return: 0,
      restock: 0,
      transfer: 0,
    });
    expect(typeof res.body.lastUpdatedAt).toBe('string');
  });

  it('top-issued возвращает товары по сумме выдачи', async () => {
    const categoryId = await createCategory(sequelize, 'Крепёж');
    const productId = await createProduct(sequelize, {
      name: 'Винт',
      categoryId,
      warehouseId,
      initialStock: 50,
    });

    await request(app.getHttpServer())
      .post('/api/operations/issue')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ productId, warehouseId, quantity: 7, recipientName: 'Иванов' });

    const res = await request(app.getHttpServer())
      .get('/api/dashboard/top-issued?period=all&limit=10')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0]).toMatchObject({ productId, issuedTotal: 7, returnTotal: 0 });
  });

  it('activity возвращает последние операции', async () => {
    const categoryId = await createCategory(sequelize, 'Крепёж');
    const productId = await createProduct(sequelize, {
      name: 'Винт',
      categoryId,
      warehouseId,
      initialStock: 10,
    });

    await request(app.getHttpServer())
      .post('/api/operations/issue')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ productId, warehouseId, quantity: 1, recipientName: 'Иванов' });

    const res = await request(app.getHttpServer())
      .get('/api/dashboard/activity?period=all&limit=20')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0]).toMatchObject({ type: 'issue', productId });
  });
});
