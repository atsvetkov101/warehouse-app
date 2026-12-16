/**
 * Zod-схемы ответов/запросов — зеркало `api.ts` (specs/v2/02-api.md).
 * Используются для валидации внешних данных на границе в `api/client.ts`.
 */
import { z } from 'zod';

// --- Доменные примитивы ---

export const roleNameSchema = z.enum(['admin', 'employee']);
export const operationTypeSchema = z.enum(['issue', 'return', 'restock', 'transfer']);

// --- Обёртки ---

export const paginationMetaSchema = z.object({
  page: z.number(),
  pageSize: z.number(),
  total: z.number(),
  totalPages: z.number(),
});

export const apiErrorSchema = z.object({
  error: z.string(),
  message: z.string(),
  details: z.record(z.unknown()).optional(),
  idempotencyKey: z.string().optional(),
  timestamp: z.string(),
});

/** Ответ 204 — пустое тело. */
export const voidSchema = z.undefined();

// --- Auth ---

export const publicUserSchema = z.object({
  id: z.string(),
  username: z.string(),
  displayName: z.string(),
  role: roleNameSchema,
  isActive: z.boolean().optional(),
});

export const loginResponseSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  user: publicUserSchema,
});

export const refreshResponseSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
});

export const meResponseSchema = publicUserSchema;

// --- Categories ---

export const categorySchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  productCount: z.number().optional(),
  createdAt: z.string(),
});

export const pagedCategoriesSchema = z.object({
  items: z.array(categorySchema),
  meta: paginationMetaSchema,
});

// --- Warehouses ---

export const warehouseSchema = z.object({
  id: z.string(),
  name: z.string(),
  code: z.string(),
  address: z.string().nullable(),
  isActive: z.boolean(),
  totalStockUnits: z.number(),
  productCount: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const pagedWarehousesSchema = z.object({
  items: z.array(warehouseSchema),
  meta: paginationMetaSchema,
});

export const warehouseDeleteSchema = z.object({
  id: z.string(),
  isActive: z.boolean(),
});

export const warehouseStockItemSchema = z.object({
  productId: z.string(),
  name: z.string(),
  sku: z.string().nullable(),
  unit: z.string(),
  category: z.object({ id: z.string(), name: z.string() }),
  quantity: z.number(),
  isActive: z.boolean(),
});

export const pagedWarehouseStocksSchema = z.object({
  items: z.array(warehouseStockItemSchema),
  meta: paginationMetaSchema,
});

// --- Products ---

export const productListItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  sku: z.string().nullable(),
  unit: z.string(),
  category: z.object({ id: z.string(), name: z.string() }),
  stockCount: z.number(),
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const productStockSchema = z.object({
  warehouse: z.object({ id: z.string(), name: z.string(), code: z.string() }),
  quantity: z.number(),
  initialQuantity: z.number(),
});

export const productCardSchema = productListItemSchema.extend({
  totalStock: z.number(),
  stocks: z.array(productStockSchema),
  totals: z.object({
    issued: z.number(),
    returned: z.number(),
    restocked: z.number(),
    transferredOut: z.number(),
    transferredIn: z.number(),
  }),
});

export const pagedProductsSchema = z.object({
  items: z.array(productListItemSchema),
  meta: paginationMetaSchema,
});

export const productDeleteSchema = z.object({
  id: z.string(),
  isActive: z.boolean(),
});

// --- Operations ---

export const operationWarehouseRefSchema = z.object({
  id: z.string(),
  name: z.string(),
  code: z.string(),
});

export const operationSchema = z.object({
  id: z.string(),
  idempotencyKey: z.string(),
  type: operationTypeSchema,
  productId: z.string(),
  product: z.object({ id: z.string(), name: z.string() }).optional(),
  userId: z.string(),
  user: z.object({ id: z.string(), displayName: z.string() }).optional(),
  warehouseId: z.string(),
  warehouse: operationWarehouseRefSchema.optional(),
  targetWarehouseId: z.string().nullable(),
  targetWarehouse: operationWarehouseRefSchema.nullable(),
  recipientName: z.string().nullable(),
  quantity: z.number(),
  comment: z.string().nullable(),
  createdAt: z.string(),
});

export const pagedOperationsSchema = z.object({
  items: z.array(operationSchema),
  meta: paginationMetaSchema,
});

// --- Dashboard ---

export const dashboardSummarySchema = z.object({
  totalProducts: z.number(),
  activeProducts: z.number(),
  totalWarehouses: z.number(),
  totalStockUnits: z.number(),
  outOfStock: z.number(),
  operationsByType: z.object({
    issue: z.number(),
    return: z.number(),
    restock: z.number(),
    transfer: z.number(),
  }),
  lastUpdatedAt: z.string(),
});

export const topIssuedItemSchema = z.object({
  productId: z.string(),
  name: z.string(),
  issuedTotal: z.number(),
  returnTotal: z.number(),
});

export const topIssuedResponseSchema = z.object({
  items: z.array(topIssuedItemSchema),
});

export const activityResponseSchema = z.object({
  items: z.array(operationSchema),
});
