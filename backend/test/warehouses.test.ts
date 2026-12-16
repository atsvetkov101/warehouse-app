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
  loginAs,
  resetData,
  seedRoles,
} from './helpers';

describe('Warehouses', () => {
  let app: INestApplication;
  let sequelize: Sequelize;
  let adminToken: string;
  let employeeToken: string;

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
  });

  it('admin создаёт склад (201) с нулевыми агрегатами', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/warehouses')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Основной', code: 'MAIN', address: 'Москва' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      name: 'Основной',
      code: 'MAIN',
      isActive: true,
      totalStockUnits: 0,
      productCount: 0,
    });
  });

  it('409 warehouse_taken при дубликате name или code', async () => {
    await createWarehouse(sequelize, { name: 'Основной', code: 'MAIN' });
    const byCode = await request(app.getHttpServer())
      .post('/api/warehouses')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Другой', code: 'MAIN' });
    expect(byCode.status).toBe(409);
    expect(byCode.body.error).toBe('warehouse_taken');

    const byName = await request(app.getHttpServer())
      .post('/api/warehouses')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Основной', code: 'OTHER' });
    expect(byName.status).toBe(409);
  });

  it('employee не может создавать склад (403)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/warehouses')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ name: 'Новый', code: 'NEW' });
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('forbidden');
  });

  it('список складов возвращает агрегаты (totalStockUnits, productCount)', async () => {
    const warehouseId = await createWarehouse(sequelize, { name: 'Основной', code: 'MAIN' });
    const categoryId = await createCategory(sequelize, 'Крепёж');
    await createProduct(sequelize, { name: 'Винт', categoryId, warehouseId, initialStock: 10 });

    const res = await request(app.getHttpServer())
      .get('/api/warehouses')
      .set('Authorization', `Bearer ${employeeToken}`);

    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0]).toMatchObject({ totalStockUnits: 10, productCount: 1 });
  });

  it('404 not_found при обновлении/удалении несуществующего склада', async () => {
    const id = randomUUID();
    const put = await request(app.getHttpServer())
      .put(`/api/warehouses/${id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'X' });
    expect(put.status).toBe(404);

    const del = await request(app.getHttpServer())
      .delete(`/api/warehouses/${id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(del.status).toBe(404);
  });

  it('409 warehouse_not_empty при деактивации склада с остатком', async () => {
    const warehouseId = await createWarehouse(sequelize, { name: 'Основной', code: 'MAIN' });
    const categoryId = await createCategory(sequelize, 'Крепёж');
    await createProduct(sequelize, { name: 'Винт', categoryId, warehouseId, initialStock: 5 });

    const res = await request(app.getHttpServer())
      .delete(`/api/warehouses/${warehouseId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(409);
    expect(res.body.error).toBe('warehouse_not_empty');
  });

  it('деактивация пустого склада: isActive=false, скрыт из списка по умолчанию', async () => {
    const warehouseId = await createWarehouse(sequelize, { name: 'Пустой', code: 'EMPTY' });

    const del = await request(app.getHttpServer())
      .delete(`/api/warehouses/${warehouseId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(del.status).toBe(200);
    expect(del.body).toEqual({ id: warehouseId, isActive: false });

    const active = await request(app.getHttpServer())
      .get('/api/warehouses')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(active.body.items).toHaveLength(0);

    const inactive = await request(app.getHttpServer())
      .get('/api/warehouses?isActive=false')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(inactive.body.items).toHaveLength(1);
  });

  it('GET /warehouses/:id/stocks возвращает остатки товаров склада', async () => {
    const warehouseId = await createWarehouse(sequelize, { name: 'Основной', code: 'MAIN' });
    const categoryId = await createCategory(sequelize, 'Крепёж');
    const productId = await createProduct(sequelize, {
      name: 'Винт',
      categoryId,
      warehouseId,
      initialStock: 12,
    });

    const res = await request(app.getHttpServer())
      .get(`/api/warehouses/${warehouseId}/stocks`)
      .set('Authorization', `Bearer ${employeeToken}`);

    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0]).toMatchObject({
      productId,
      name: 'Винт',
      quantity: 12,
      category: { id: categoryId, name: 'Крепёж' },
    });

    const filtered = await request(app.getHttpServer())
      .get(`/api/warehouses/${warehouseId}/stocks?inStock=true&name=винт`)
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(filtered.body.items).toHaveLength(1);
  });

  it('404 not_found для остатков несуществующего склада', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/warehouses/${randomUUID()}/stocks`)
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('not_found');
  });
});
