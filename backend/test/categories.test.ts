import { INestApplication } from '@nestjs/common';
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

describe('Categories', () => {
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

  it('admin создаёт категорию (201) и получает productCount в списке', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Крепёж', description: 'Метизы' });

    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ name: 'Крепёж', productCount: 0 });

    const list = await request(app.getHttpServer())
      .get('/api/categories')
      .set('Authorization', `Bearer ${employeeToken}`);

    expect(list.status).toBe(200);
    expect(list.body.items[0]).toMatchObject({ name: 'Крепёж', productCount: 0 });
  });

  it('409 category_taken при дубликате названия', async () => {
    await createCategory(sequelize, 'Крепёж');
    const res = await request(app.getHttpServer())
      .post('/api/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Крепёж' });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('category_taken');
  });

  it('employee не может создавать категории (403 forbidden)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/categories')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ name: 'Новая' });
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('forbidden');
  });

  it('422 validation_failed при пустом названии', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: '' });
    expect(res.status).toBe(422);
    expect(res.body.error).toBe('validation_failed');
  });

  it('409 category_in_use при удалении категории с товарами', async () => {
    const categoryId = await createCategory(sequelize, 'Крепёж');
    await createProduct(sequelize, { name: 'Винт', categoryId, warehouseId, initialStock: 5 });

    const res = await request(app.getHttpServer())
      .delete(`/api/categories/${categoryId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(409);
    expect(res.body.error).toBe('category_in_use');
  });

  it('204 при удалении пустой категории', async () => {
    const categoryId = await createCategory(sequelize, 'Пустая');
    const res = await request(app.getHttpServer())
      .delete(`/api/categories/${categoryId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(204);
  });
});
