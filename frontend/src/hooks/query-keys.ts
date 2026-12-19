import type {
  ListCategoriesParams,
  ListOperationsParams,
  ListProductOperationsParams,
  ListProductsParams,
  ListWarehousesParams,
  ListWarehouseStocksParams,
} from '../api/endpoints';
import type { DashboardPeriod } from '../types/api';

export const queryKeys = {
  products: (params: ListProductsParams) => ['products', params] as const,
  product: (id: string) => ['product', id] as const,
  productOperations: (id: string, params: ListProductOperationsParams) =>
    ['product-operations', id, params] as const,
  categories: (params: ListCategoriesParams) => ['categories', params] as const,
  warehouses: (params: ListWarehousesParams) => ['warehouses', params] as const,
  warehouseStocks: (warehouseId: string, params: ListWarehouseStocksParams) =>
    ['warehouse-stocks', warehouseId, params] as const,
  operations: (params: ListOperationsParams) => ['operations', params] as const,
  dashboardSummary: (warehouseId?: string) =>
    ['dashboard', 'summary', warehouseId ?? null] as const,
  dashboardTopIssued: (period: DashboardPeriod, warehouseId?: string) =>
    ['dashboard', 'top-issued', period, warehouseId ?? null] as const,
  dashboardActivity: (period: DashboardPeriod, warehouseId?: string) =>
    ['dashboard', 'activity', period, warehouseId ?? null] as const,
};
