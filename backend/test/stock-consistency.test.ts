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
  getSequelize,
  getStock,
  loginAs,
  resetData,
  seedRoles,
} from './helpers';

async function journalSums(
  sequelize: Sequelize,
  productId: string,
): Promise<Record<string, number>> {
  const rows = await sequelize.query<{ type: string; total: string }>(
    `SELECT "type", SUM("quantity")::text AS total FROM "operations" WHERE "product_id" = :id GROUP BY "type"`,
    { replacements: { id: productId }, type: QueryTypes.SELECT },
  );
  const result: Record<string, number> = { issue: 0, return: 0, restock: 0 };
  for (const row of rows) {
    result[row.type] = Number(row.total);
  }
  return result;
}

describe('Stock consistency (T1, BR-2)', () => {
  let app: INestApplication;
  let sequelize: Sequelize;
  let adminToken: string;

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
  });

  it('остаток сходится с журналом после серии операций', async () => {
    const categoryId = await createCategory(sequelize, 'Крепёж');
    const initialStock = 100;
    const productId = await createProduct(sequelize, { name: 'Винт', categoryId, initialStock });

    const run = (path: string, quantity: number, recipientName?: string) => {
      const body: Record<string, unknown> = { productId, quantity };
      if (recipientName !== undefined) body['recipientName'] = recipientName;
      return request(app.getHttpServer())
        .post(`/api/operations/${path}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .set('Idempotency-Key', randomUUID())
        .send(body);
    };

    expect((await run('issue', 30, 'Иванов')).status).toBe(201);
    expect((await run('issue', 40, 'Петров')).status).toBe(201);
    expect((await run('return', 10, 'Иванов')).status).toBe(201);
    expect((await run('restock', 50, 'Поставщик')).status).toBe(201);

    const sums = await journalSums(sequelize, productId);
    const expected = initialStock - sums['issue']! + sums['return']! + sums['restock']!;

    expect(expected).toBe(90);
    expect(await getStock(sequelize, productId)).toBe(expected);
  });
});
