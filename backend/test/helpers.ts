import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/sequelize';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { validationExceptionFactory } from '../src/common/validation/validation-exception.factory';

export const ROLE_ADMIN_ID = '11111111-1111-4111-8111-111111111111';
export const ROLE_EMPLOYEE_ID = '22222222-2222-4222-8222-222222222222';

/** Собирает Nest-приложение как в main.ts (prefix, пайпы, фильтр), без listen. */
export async function createTestApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication();
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: validationExceptionFactory,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());
  await app.init();
  return app;
}

export function getSequelize(app: INestApplication): Sequelize {
  return app.get<Sequelize>(getConnectionToken());
}

export async function resetData(sequelize: Sequelize): Promise<void> {
  await sequelize.query(
    'TRUNCATE "operations", "stocks", "warehouses", "products", "users", "categories", "roles" RESTART IDENTITY CASCADE',
  );
}

export async function seedRoles(sequelize: Sequelize): Promise<void> {
  await sequelize.query(
    `INSERT INTO "roles" ("id", "name", "description") VALUES
       (:admin, 'admin', 'Администратор'),
       (:employee, 'employee', 'Сотрудник')
     ON CONFLICT ("name") DO NOTHING`,
    { replacements: { admin: ROLE_ADMIN_ID, employee: ROLE_EMPLOYEE_ID } },
  );
}

export async function createUser(
  sequelize: Sequelize,
  params: {
    username: string;
    password: string;
    roleId: string;
    displayName?: string;
    isActive?: boolean;
  },
): Promise<string> {
  const id = randomUUID();
  const passwordHash = await bcrypt.hash(params.password, 10);
  await sequelize.query(
    `INSERT INTO "users" ("id", "username", "password_hash", "display_name", "role_id", "is_active")
     VALUES (:id, :username, :passwordHash, :displayName, :roleId, :isActive)`,
    {
      replacements: {
        id,
        username: params.username,
        passwordHash,
        displayName: params.displayName ?? params.username,
        roleId: params.roleId,
        isActive: params.isActive ?? true,
      },
    },
  );
  return id;
}

export async function createCategory(sequelize: Sequelize, name: string): Promise<string> {
  const id = randomUUID();
  await sequelize.query(
    `INSERT INTO "categories" ("id", "name", "description") VALUES (:id, :name, NULL)`,
    { replacements: { id, name } },
  );
  return id;
}

export async function createWarehouse(
  sequelize: Sequelize,
  params: { name: string; code: string; address?: string; isActive?: boolean },
): Promise<string> {
  const id = randomUUID();
  await sequelize.query(
    `INSERT INTO "warehouses" ("id", "name", "code", "address", "is_active")
     VALUES (:id, :name, :code, :address, :isActive)`,
    {
      replacements: {
        id,
        name: params.name,
        code: params.code,
        address: params.address ?? null,
        isActive: params.isActive ?? true,
      },
    },
  );
  return id;
}

export async function createProduct(
  sequelize: Sequelize,
  params: {
    name: string;
    categoryId: string;
    warehouseId: string;
    unit?: string;
    initialStock?: number;
    sku?: string | null;
    isActive?: boolean;
  },
): Promise<string> {
  const id = randomUUID();
  const initialStock = params.initialStock ?? 0;
  await sequelize.query(
    `INSERT INTO "products" ("id", "name", "sku", "category_id", "unit", "is_active")
     VALUES (:id, :name, :sku, :categoryId, :unit, :isActive)`,
    {
      replacements: {
        id,
        name: params.name,
        sku: params.sku ?? null,
        categoryId: params.categoryId,
        unit: params.unit ?? 'шт',
        isActive: params.isActive ?? true,
      },
    },
  );
  await sequelize.query(
    `INSERT INTO "stocks" ("id", "product_id", "warehouse_id", "quantity", "initial_quantity")
     VALUES (:id, :productId, :warehouseId, :initialStock, :initialStock)`,
    {
      replacements: {
        id: randomUUID(),
        productId: id,
        warehouseId: params.warehouseId,
        initialStock,
      },
    },
  );
  return id;
}

/** Остаток товара на складе либо суммарно по всем складам (если warehouseId не задан). */
export async function getStock(
  sequelize: Sequelize,
  productId: string,
  warehouseId?: string,
): Promise<number> {
  if (warehouseId) {
    const rows = await sequelize.query<{ quantity: number }>(
      `SELECT "quantity" FROM "stocks" WHERE "product_id" = :id AND "warehouse_id" = :warehouseId`,
      { replacements: { id: productId, warehouseId }, type: QueryTypes.SELECT },
    );
    return rows[0]?.quantity ?? 0;
  }
  const rows = await sequelize.query<{ total: string }>(
    `SELECT COALESCE(SUM("quantity"), 0)::text AS total FROM "stocks" WHERE "product_id" = :id`,
    { replacements: { id: productId }, type: QueryTypes.SELECT },
  );
  return Number(rows[0]?.total ?? 0);
}

export async function loginAs(
  app: INestApplication,
  username: string,
  password: string,
): Promise<string> {
  const response = await request(app.getHttpServer())
    .post('/api/auth/login')
    .send({ username, password });
  return response.body.accessToken as string;
}
