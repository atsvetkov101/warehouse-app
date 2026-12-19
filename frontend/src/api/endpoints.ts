import { apiFetch } from './client';
import {
  activityResponseSchema,
  categorySchema,
  dashboardSummarySchema,
  loginResponseSchema,
  meResponseSchema,
  operationSchema,
  pagedCategoriesSchema,
  pagedOperationsSchema,
  pagedProductsSchema,
  pagedWarehouseStocksSchema,
  pagedWarehousesSchema,
  productCardSchema,
  productDeleteSchema,
  refreshResponseSchema,
  topIssuedResponseSchema,
  voidSchema,
  warehouseDeleteSchema,
  warehouseSchema,
} from '../types/api.schemas';
import type {
  CategoryInput,
  DashboardPeriod,
  LoginRequest,
  OperationInput,
  OperationType,
  ProductCreateInput,
  ProductUpdateInput,
  RefreshRequest,
  TransferInput,
  WarehouseInput,
} from '../types/api';

export type SortDir = 'asc' | 'desc';

export type ListProductsParams = {
  page?: number;
  pageSize?: number;
  name?: string;
  sku?: string;
  categoryId?: string;
  warehouseId?: string;
  inStock?: boolean;
  isActive?: boolean;
  sortBy?: string;
  sortDir?: SortDir;
};

export type ListCategoriesParams = {
  page?: number;
  pageSize?: number;
  name?: string;
  sortBy?: string;
  sortDir?: SortDir;
};

export type ListWarehousesParams = {
  page?: number;
  pageSize?: number;
  name?: string;
  isActive?: boolean;
  sortBy?: string;
  sortDir?: SortDir;
};

export type ListWarehouseStocksParams = {
  page?: number;
  pageSize?: number;
  name?: string;
  categoryId?: string;
  inStock?: boolean;
  sortBy?: string;
  sortDir?: SortDir;
};

export type ListOperationsParams = {
  page?: number;
  pageSize?: number;
  type?: OperationType;
  productId?: string;
  userId?: string;
  warehouseId?: string;
  targetWarehouseId?: string;
  from?: string;
  to?: string;
  sortBy?: string;
  sortDir?: SortDir;
};

export type ListProductOperationsParams = {
  page?: number;
  pageSize?: number;
  type?: OperationType;
  warehouseId?: string;
};

// --- Auth ---
export const authApi = {
  login: (body: LoginRequest) =>
    apiFetch('/auth/login', { method: 'POST', body, schema: loginResponseSchema }),
  refresh: (body: RefreshRequest) =>
    apiFetch('/auth/refresh', {
      method: 'POST',
      body,
      schema: refreshResponseSchema,
      skipAuthRefresh: true,
    }),
  me: () => apiFetch('/auth/me', { schema: meResponseSchema }),
};

// --- Categories ---
export const categoriesApi = {
  list: (params: ListCategoriesParams = {}) =>
    apiFetch(`/categories${query(params)}`, { schema: pagedCategoriesSchema }),
  create: (body: CategoryInput) =>
    apiFetch('/categories', { method: 'POST', body, schema: categorySchema }),
  update: (id: string, body: CategoryInput) =>
    apiFetch(`/categories/${id}`, { method: 'PUT', body, schema: categorySchema }),
  remove: (id: string) => apiFetch(`/categories/${id}`, { method: 'DELETE', schema: voidSchema }),
};

// --- Warehouses ---
export const warehousesApi = {
  list: (params: ListWarehousesParams = {}) =>
    apiFetch(`/warehouses${query(params)}`, { schema: pagedWarehousesSchema }),
  create: (body: WarehouseInput) =>
    apiFetch('/warehouses', { method: 'POST', body, schema: warehouseSchema }),
  update: (id: string, body: WarehouseInput) =>
    apiFetch(`/warehouses/${id}`, { method: 'PUT', body, schema: warehouseSchema }),
  remove: (id: string) =>
    apiFetch(`/warehouses/${id}`, { method: 'DELETE', schema: warehouseDeleteSchema }),
  stocks: (warehouseId: string, params: ListWarehouseStocksParams = {}) =>
    apiFetch(`/warehouses/${warehouseId}/stocks${query(params)}`, {
      schema: pagedWarehouseStocksSchema,
    }),
};

// --- Products ---
export const productsApi = {
  list: (params: ListProductsParams = {}) =>
    apiFetch(`/products${query(params)}`, { schema: pagedProductsSchema }),
  get: (id: string) => apiFetch(`/products/${id}`, { schema: productCardSchema }),
  create: (body: ProductCreateInput) =>
    apiFetch('/products', { method: 'POST', body, schema: productCardSchema }),
  update: (id: string, body: ProductUpdateInput) =>
    apiFetch(`/products/${id}`, { method: 'PUT', body, schema: productCardSchema }),
  remove: (id: string) =>
    apiFetch(`/products/${id}`, { method: 'DELETE', schema: productDeleteSchema }),
  operations: (productId: string, params: ListProductOperationsParams = {}) =>
    apiFetch(`/products/${productId}/operations${query(params)}`, {
      schema: pagedOperationsSchema,
    }),
};

// --- Operations ---
export const operationsApi = {
  issue: (body: OperationInput, idempotencyKey: string) =>
    apiFetch('/operations/issue', {
      method: 'POST',
      body,
      idempotencyKey,
      schema: operationSchema,
    }),
  ret: (body: OperationInput, idempotencyKey: string) =>
    apiFetch('/operations/return', {
      method: 'POST',
      body,
      idempotencyKey,
      schema: operationSchema,
    }),
  restock: (body: OperationInput, idempotencyKey: string) =>
    apiFetch('/operations/restock', {
      method: 'POST',
      body,
      idempotencyKey,
      schema: operationSchema,
    }),
  transfer: (body: TransferInput, idempotencyKey: string) =>
    apiFetch('/operations/transfer', {
      method: 'POST',
      body,
      idempotencyKey,
      schema: operationSchema,
    }),
  listAll: (params: ListOperationsParams = {}) =>
    apiFetch(`/operations${query(params)}`, { schema: pagedOperationsSchema }),
};

// --- Dashboard ---
export const dashboardApi = {
  summary: (warehouseId?: string) =>
    apiFetch(`/dashboard/summary${query({ warehouseId })}`, { schema: dashboardSummarySchema }),
  topIssued: (period: DashboardPeriod = '7d', limit = 10, warehouseId?: string) =>
    apiFetch(`/dashboard/top-issued${query({ period, limit, warehouseId })}`, {
      schema: topIssuedResponseSchema,
    }),
  activity: (period: DashboardPeriod = '7d', limit = 20, warehouseId?: string) =>
    apiFetch(`/dashboard/activity${query({ period, limit, warehouseId })}`, {
      schema: activityResponseSchema,
    }),
};

function query(params: Record<string, unknown>): string {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== '');
  if (entries.length === 0) return '';
  const qs = new URLSearchParams(entries.map(([k, v]) => [k, String(v)])).toString();
  return `?${qs}`;
}
