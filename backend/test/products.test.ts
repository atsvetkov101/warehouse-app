import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  ROLE_ADMIN_ID,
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

describe('Products', () => {
  let app: INestApplication;
  let sequelize: Sequelize;
  let adminToken: string;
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
    await createUser(sequelize, { username: 'admin', password: 'admin123', roleId: ROLE_ADMIN_ID });
    await createUser(sequelize, {
      username: 'employee1',
      password: 'emp123',
      roleId: ROLE_EMPLOYEE_ID,
    });
    adminToken = await loginAs(app, 'admin', 'admin123');
    employeeToken = await loginAs(app, 'employee1', 'emp123');
    warehouseId = await createWarehouse(sequelize, { name: 'Основной', code: 'MAIN' });
  });

  it('admin создаёт товар: начальный остаток на выбранном складе', async () => {
    const categoryId = await createCategory(sequelize, 'Крепёж');
    const res = await request(app.getHttpServer())
      .post('/api/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Винт М6',
        sku: 'VT-M6',
        categoryId,
        unit: 'шт',
        warehouseId,
        initialStock: 100,
      });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      name: 'Винт М6',
      sku: 'VT-M6',
      totalStock: 100,
      stockCount: 100,
    });
    expect(res.body.category).toMatchObject({ id: categoryId, name: 'Крепёж' });
    expect(res.body.stocks).toHaveLength(1);
    expect(res.body.stocks[0]).toMatchObject({
      warehouse: { id: warehouseId },
      quantity: 100,
      initialQuantity: 100,
    });
    expect(res.body.initialStock).toBeUndefined();
  });

  it('409 sku_taken при повторном артикуле', async () => {
    const categoryId = await createCategory(sequelize, 'Крепёж');
    await createProduct(sequelize, {
      name: 'A',
      categoryId,
      warehouseId,
      sku: 'SKU-1',
      initialStock: 1,
    });
    const res = await request(app.getHttpServer())
      .post('/api/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'B', sku: 'SKU-1', categoryId, unit: 'шт', warehouseId, initialStock: 1 });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('sku_taken');
  });

  it('404 not_found при несуществующей категории', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'B', categoryId: randomUUID(), unit: 'шт', warehouseId, initialStock: 1 });
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('not_found');
  });

  it('404 not_found при несуществующем складе', async () => {
    const categoryId = await createCategory(sequelize, 'Крепёж');
    const res = await request(app.getHttpServer())
      .post('/api/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'B', categoryId, unit: 'шт', warehouseId: randomUUID(), initialStock: 1 });
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('not_found');
  });

  it('список по умолчанию скрывает неактивные товары', async () => {
    const categoryId = await createCategory(sequelize, 'Крепёж');
    await createProduct(sequelize, { name: 'Активный', categoryId, warehouseId, initialStock: 5 });
    await createProduct(sequelize, {
      name: 'Скрытый',
      categoryId,
      warehouseId,
      initialStock: 5,
      isActive: false,
    });

    const res = await request(app.getHttpServer())
      .get('/api/products')
      .set('Authorization', `Bearer ${employeeToken}`);

    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].name).toBe('Активный');
    expect(res.body.items[0].initialStock).toBeUndefined();
    expect(res.body.meta).toMatchObject({ page: 1, pageSize: 20, total: 1, totalPages: 1 });
  });

  it('поиск по названию case-insensitive', async () => {
    const categoryId = await createCategory(sequelize, 'Крепёж');
    await createProduct(sequelize, { name: 'Винт М6', categoryId, warehouseId, initialStock: 5 });
    await createProduct(sequelize, { name: 'Гайка М6', categoryId, warehouseId, initialStock: 5 });

    const res = await request(app.getHttpServer())
      .get('/api/products?name=винт')
      .set('Authorization', `Bearer ${employeeToken}`);

    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].name).toBe('Винт М6');
  });

  it('список с фильтром по складу считает остаток по этому складу', async () => {
    const categoryId = await createCategory(sequelize, 'Крепёж');
    const otherWarehouse = await createWarehouse(sequelize, { name: 'Резервный', code: 'RES' });
    const productId = await createProduct(sequelize, {
      name: 'Винт',
      categoryId,
      warehouseId,
      initialStock: 10,
    });

    const res = await request(app.getHttpServer())
      .get(`/api/products?warehouseId=${otherWarehouse}`)
      .set('Authorization', `Bearer ${employeeToken}`);

    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0]).toMatchObject({ id: productId, stockCount: 0 });

    const filtered = await request(app.getHttpServer())
      .get(`/api/products?warehouseId=${otherWarehouse}&inStock=true`)
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(filtered.body.items).toHaveLength(0);
  });

  it('карточка содержит остатки по складам и totals по операциям', async () => {
    const categoryId = await createCategory(sequelize, 'Крепёж');
    const productId = await createProduct(sequelize, {
      name: 'Винт',
      categoryId,
      warehouseId,
      initialStock: 20,
    });

    await request(app.getHttpServer())
      .post('/api/operations/issue')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ productId, warehouseId, quantity: 5, recipientName: 'Иванов' });

    const res = await request(app.getHttpServer())
      .get(`/api/products/${productId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ totalStock: 15, stockCount: 15 });
    expect(res.body.stocks).toHaveLength(1);
    expect(res.body.stocks[0]).toMatchObject({ quantity: 15, initialQuantity: 20 });
    expect(res.body.totals).toEqual({
      issued: 5,
      returned: 0,
      restocked: 0,
      transferredOut: 0,
      transferredIn: 0,
    });
  });

  it('журнал операций по товару доступен на /products/:id/operations', async () => {
    const categoryId = await createCategory(sequelize, 'Крепёж');
    const productId = await createProduct(sequelize, {
      name: 'Винт',
      categoryId,
      warehouseId,
      initialStock: 10,
    });

    await request(app.getHttpServer())
      .post('/api/operations/issue')
      .set('Authorization', `Bearer ${employeeToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ productId, warehouseId, quantity: 2, recipientName: 'Петров' });

    const res = await request(app.getHttpServer())
      .get(`/api/products/${productId}/operations`)
      .set('Authorization', `Bearer ${employeeToken}`);

    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0]).toMatchObject({ type: 'issue', quantity: 2 });
    expect(res.body.meta.total).toBe(1);
  });

  it('404 на журнал несуществующего товара', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/products/${randomUUID()}/operations`)
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(res.status).toBe(404);
  });

  it('soft-delete: isActive=false, товар скрыт из списка', async () => {
    const categoryId = await createCategory(sequelize, 'Крепёж');
    const productId = await createProduct(sequelize, {
      name: 'Винт',
      categoryId,
      warehouseId,
      initialStock: 5,
    });

    const del = await request(app.getHttpServer())
      .delete(`/api/products/${productId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(del.status).toBe(200);
    expect(del.body).toEqual({ id: productId, isActive: false });

    const list = await request(app.getHttpServer())
      .get('/api/products')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(list.body.items).toHaveLength(0);

    const listInactive = await request(app.getHttpServer())
      .get('/api/products?isActive=false')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listInactive.body.items).toHaveLength(1);
  });

  it('PUT не меняет остаток', async () => {
    const categoryId = await createCategory(sequelize, 'Крепёж');
    const productId = await createProduct(sequelize, {
      name: 'Винт',
      categoryId,
      warehouseId,
      initialStock: 10,
    });

    const res = await request(app.getHttpServer())
      .put(`/api/products/${productId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Винт обновлённый' });

    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Винт обновлённый');
    expect(await getStock(sequelize, productId, warehouseId)).toBe(10);
  });

  it('employee не может создавать товары (403)', async () => {
    const categoryId = await createCategory(sequelize, 'Крепёж');
    const res = await request(app.getHttpServer())
      .post('/api/products')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ name: 'X', categoryId, unit: 'шт', warehouseId, initialStock: 1 });
    expect(res.status).toBe(403);
  });
});
