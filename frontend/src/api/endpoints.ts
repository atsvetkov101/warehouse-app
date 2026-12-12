import { apiFetch } from './client';
import {
  DashboardSummary,
  LoginRequest,
  LoginResponse,
  Operation,
  OperationInput,
  Paged,
  ProductCard,
  ProductCreateInput,
  ProductListItem,
  ProductUpdateInput,
  RefreshRequest,
  RefreshResponse,
  Category,
  CategoryInput,
  TopIssuedItem,
  DashboardPeriod,
} from '../types/api';

// --- Auth ---
export const authApi = {
  login: (body: LoginRequest) => apiFetch<LoginResponse>('/auth/login', { method: 'POST', body }),
  refresh: (body: RefreshRequest) =>
    apiFetch<RefreshResponse>('/auth/refresh', { method: 'POST', body }),
  me: () =>
    apiFetch<{
      id: string;
      username: string;
      displayName: string;
      role: string;
      isActive: boolean;
    }>('/auth/me'),
};

// --- Categories ---
export const categoriesApi = {
  list: (params: { page?: number; pageSize?: number } = {}) =>
    apiFetch<Paged<Category>>('/categories' + query(params)),
  create: (body: CategoryInput) => apiFetch<Category>('/categories', { method: 'POST', body }),
  update: (id: string, body: CategoryInput) =>
    apiFetch<Category>(`/categories/${id}`, { method: 'PUT', body }),
  remove: (id: string) => apiFetch<void>(`/categories/${id}`, { method: 'DELETE' }),
};

// --- Products ---
export const productsApi = {
  list: (
    params: {
      page?: number;
      pageSize?: number;
      name?: string;
      categoryId?: string;
      inStock?: boolean;
    } = {},
  ) => apiFetch<Paged<ProductListItem>>('/products' + query(params)),
  get: (id: string) => apiFetch<ProductCard>(`/products/${id}`),
  create: (body: ProductCreateInput) =>
    apiFetch<ProductListItem>('/products', { method: 'POST', body }),
  update: (id: string, body: ProductUpdateInput) =>
    apiFetch<ProductListItem>(`/products/${id}`, { method: 'PUT', body }),
  remove: (id: string) =>
    apiFetch<{ id: string; isActive: boolean }>(`/products/${id}`, { method: 'DELETE' }),
  operations: (productId: string, params: { page?: number; pageSize?: number } = {}) =>
    apiFetch<Paged<Operation>>(`/products/${productId}/operations` + query(params)),
};

// --- Operations ---
export const operationsApi = {
  issue: (body: OperationInput, idempotencyKey: string) =>
    apiFetch<Operation>('/operations/issue', { method: 'POST', body, idempotencyKey }),
  ret: (body: OperationInput, idempotencyKey: string) =>
    apiFetch<Operation>('/operations/return', { method: 'POST', body, idempotencyKey }),
  restock: (body: OperationInput, idempotencyKey: string) =>
    apiFetch<Operation>('/operations/restock', { method: 'POST', body, idempotencyKey }),
  listAll: (params: { page?: number; pageSize?: number; type?: string } = {}) =>
    apiFetch<Paged<Operation>>('/operations' + query(params)),
};

// --- Dashboard ---
export const dashboardApi = {
  summary: () => apiFetch<DashboardSummary>('/dashboard/summary'),
  topIssued: (period: DashboardPeriod = '7d', limit = 10) =>
    apiFetch<{ items: TopIssuedItem[] }>(`/dashboard/top-issued?period=${period}&limit=${limit}`),
  activity: (period: DashboardPeriod = '7d', limit = 20) =>
    apiFetch<{ items: Operation[] }>(`/dashboard/activity?period=${period}&limit=${limit}`),
};

function query(params: Record<string, unknown>): string {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined);
  if (entries.length === 0) return '';
  const qs = new URLSearchParams(entries.map(([k, v]) => [k, String(v)])).toString();
  return `?${qs}`;
}
