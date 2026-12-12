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
  productCardSchema,
  productDeleteSchema,
  productListItemSchema,
  refreshResponseSchema,
  topIssuedResponseSchema,
  voidSchema,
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
} from '../types/api';

export type SortDir = 'asc' | 'desc';

export type ListProductsParams = {
  page?: number;
  pageSize?: number;
  name?: string;
  sku?: string;
  categoryId?: string;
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

export type ListOperationsParams = {
  page?: number;
  pageSize?: number;
  type?: OperationType;
  productId?: string;
  userId?: string;
  from?: string;
  to?: string;
  sortBy?: string;
  sortDir?: SortDir;
};

export type ListProductOperationsParams = {
  page?: number;
  pageSize?: number;
  type?: OperationType;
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

// --- Products ---
export const productsApi = {
  list: (params: ListProductsParams = {}) =>
    apiFetch(`/products${query(params)}`, { schema: pagedProductsSchema }),
  get: (id: string) => apiFetch(`/products/${id}`, { schema: productCardSchema }),
  create: (body: ProductCreateInput) =>
    apiFetch('/products', { method: 'POST', body, schema: productListItemSchema }),
  update: (id: string, body: ProductUpdateInput) =>
    apiFetch(`/products/${id}`, { method: 'PUT', body, schema: productListItemSchema }),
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
  listAll: (params: ListOperationsParams = {}) =>
    apiFetch(`/operations${query(params)}`, { schema: pagedOperationsSchema }),
};

// --- Dashboard ---
export const dashboardApi = {
  summary: () => apiFetch('/dashboard/summary', { schema: dashboardSummarySchema }),
  topIssued: (period: DashboardPeriod = '7d', limit = 10) =>
    apiFetch(`/dashboard/top-issued?period=${period}&limit=${limit}`, {
      schema: topIssuedResponseSchema,
    }),
  activity: (period: DashboardPeriod = '7d', limit = 20) =>
    apiFetch(`/dashboard/activity?period=${period}&limit=${limit}`, {
      schema: activityResponseSchema,
    }),
};

function query(params: Record<string, unknown>): string {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== '');
  if (entries.length === 0) return '';
  const qs = new URLSearchParams(entries.map(([k, v]) => [k, String(v)])).toString();
  return `?${qs}`;
}
