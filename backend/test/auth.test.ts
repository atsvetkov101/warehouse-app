import { INestApplication } from '@nestjs/common';
import type { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  ROLE_ADMIN_ID,
  createTestApp,
  createUser,
  getSequelize,
  resetData,
  seedRoles,
} from './helpers';

describe('Auth', () => {
  let app: INestApplication;
  let sequelize: Sequelize;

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
  });

  it('выдаёт токены и роль для валидных данных', async () => {
    await createUser(sequelize, {
      username: 'admin',
      password: 'admin123',
      roleId: ROLE_ADMIN_ID,
      displayName: 'Админ',
    });

    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ username: 'admin', password: 'admin123' });

    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeTruthy();
    expect(res.body.refreshToken).toBeTruthy();
    expect(res.body.user).toMatchObject({ username: 'admin', role: 'admin', isActive: true });
  });

  it('401 при неверном пароле', async () => {
    await createUser(sequelize, { username: 'admin', password: 'admin123', roleId: ROLE_ADMIN_ID });

    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ username: 'admin', password: 'wrong' });

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('unauthorized');
  });

  it('403 user_inactive для деактивированного пользователя', async () => {
    await createUser(sequelize, {
      username: 'ghost',
      password: 'secret',
      roleId: ROLE_ADMIN_ID,
      isActive: false,
    });

    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ username: 'ghost', password: 'secret' });

    expect(res.status).toBe(403);
    expect(res.body.error).toBe('user_inactive');
  });

  it('422 validation_failed при пустом теле', async () => {
    const res = await request(app.getHttpServer()).post('/api/auth/login').send({});
    expect(res.status).toBe(422);
    expect(res.body.error).toBe('validation_failed');
  });

  it('GET /auth/me возвращает текущего пользователя по токену', async () => {
    await createUser(sequelize, {
      username: 'admin',
      password: 'admin123',
      roleId: ROLE_ADMIN_ID,
      displayName: 'Админ',
    });
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ username: 'admin', password: 'admin123' });
    const token = login.body.accessToken as string;

    const res = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ username: 'admin', displayName: 'Админ', role: 'admin' });
  });

  it('401 без токена', async () => {
    const res = await request(app.getHttpServer()).get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('unauthorized');
  });

  it('refresh выдаёт новую пару токенов', async () => {
    await createUser(sequelize, { username: 'admin', password: 'admin123', roleId: ROLE_ADMIN_ID });
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ username: 'admin', password: 'admin123' });

    const res = await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .send({ refreshToken: login.body.refreshToken });

    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeTruthy();
    expect(res.body.refreshToken).toBeTruthy();
  });
});
