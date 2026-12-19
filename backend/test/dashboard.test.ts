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

  it('summary с warehouseId считает остаток и наличие по выбранному складу', async () => {
    const categoryId = await createCategory(sequelize, 'Крепёж');
    const secondWarehouseId = await createWarehouse(sequelize, { name: 'Резервный', code: 'RES' });

    // A: 10 на MAIN
    await createProduct(sequelize, { name: 'Товар A', categoryId, warehouseId, initialStock: 10 });
    // B: 5 на RES
    await createProduct(sequelize, {
      name: 'Товар B',
      categoryId,
      warehouseId: secondWarehouseId,
      initialStock: 5,
    });
    // C: 0 на MAIN, 4 на RES — на MAIN нет в наличии, суммарно есть
    const productC = await createProduct(sequelize, {
      name: 'Товар C',
      categoryId,
      warehouseId,
      initialStock: 0,
    });
    await sequelize.query(
      `INSERT INTO "stocks" ("id", "product_id", "warehouse_id", "quantity", "initial_quantity")
       VALUES (:id, :productId, :warehouseId, 4, 4)`,
      { replacements: { id: randomUUID(), productId: productC, warehouseId: secondWarehouseId } },
    );

    // Без склада — суммарно по всем складам.
    const globalRes = await request(app.getHttpServer())
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(globalRes.status).toBe(200);
    expect(globalRes.body).toMatchObject({ totalStockUnits: 19, outOfStock: 0 });

    // MAIN: 10 единиц; нет в наличии B (нет строки) и C (0).
    const mainRes = await request(app.getHttpServer())
      .get(`/api/dashboard/summary?warehouseId=${warehouseId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(mainRes.status).toBe(200);
    expect(mainRes.body).toMatchObject({ totalStockUnits: 10, outOfStock: 2 });

    // RES: 5 + 4 = 9 единиц; нет в наличии A (нет строки).
    const resRes = await request(app.getHttpServer())
      .get(`/api/dashboard/summary?warehouseId=${secondWarehouseId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(resRes.status).toBe(200);
    expect(resRes.body).toMatchObject({ totalStockUnits: 9, outOfStock: 1 });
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
