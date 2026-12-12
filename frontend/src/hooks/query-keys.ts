import type {
  ListCategoriesParams,
  ListOperationsParams,
  ListProductOperationsParams,
  ListProductsParams,
} from '../api/endpoints';
import type { DashboardPeriod } from '../types/api';

export const queryKeys = {
  products: (params: ListProductsParams) => ['products', params] as const,
  product: (id: string) => ['product', id] as const,
  productOperations: (id: string, params: ListProductOperationsParams) =>
    ['product-operations', id, params] as const,
  categories: (params: ListCategoriesParams) => ['categories', params] as const,
  operations: (params: ListOperationsParams) => ['operations', params] as const,
  dashboardSummary: () => ['dashboard', 'summary'] as const,
  dashboardTopIssued: (period: DashboardPeriod) => ['dashboard', 'top-issued', period] as const,
  dashboardActivity: (period: DashboardPeriod) => ['dashboard', 'activity', period] as const,
};
