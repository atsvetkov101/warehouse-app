/**
 * Типизированный API-контракт «Склад» — зеркало specs/v2/02-api.md.
 * Единый источник правды для backend (DTO) и frontend (api-клиент).
 */

// --- Доменные примитивы ---

export const RoleName = {
  Admin: 'admin',
  Employee: 'employee',
} as const;
export type RoleName = (typeof RoleName)[keyof typeof RoleName];

export const OperationType = {
  Issue: 'issue',
  Return: 'return',
  Restock: 'restock',
  Transfer: 'transfer',
} as const;
export type OperationType = (typeof OperationType)[keyof typeof OperationType];

// --- Обёртки ---

export type PaginationMeta = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export type Paged<T> = {
  items: T[];
  meta: PaginationMeta;
};

export type ApiError = {
  error: string;
  message: string;
  details?: Record<string, unknown> | undefined;
  idempotencyKey?: string | undefined;
  timestamp: string;
};

// --- Auth ---

export type LoginRequest = {
  username: string;
  password: string;
};

export type LoginResponse = {
  accessToken: string;
  refreshToken: string;
  user: PublicUser;
};

export type PublicUser = {
  id: string;
  username: string;
  displayName: string;
  role: RoleName;
  isActive?: boolean | undefined;
};

export type MeResponse = PublicUser;

export type RefreshRequest = { refreshToken: string };
export type RefreshResponse = { accessToken: string; refreshToken: string };

// --- Categories ---

export type Category = {
  id: string;
  name: string;
  description: string | null;
  productCount?: number | undefined;
  createdAt: string;
};

export type CategoryInput = { name: string; description?: string };

// --- Warehouses ---

export type Warehouse = {
  id: string;
  name: string;
  code: string;
  address: string | null;
  isActive: boolean;
  totalStockUnits: number;
  productCount: number;
  createdAt: string;
  updatedAt: string;
};

export type WarehouseInput = {
  name: string;
  code: string;
  address?: string;
};

export type WarehouseRef = {
  id: string;
  name: string;
  code: string;
};

export type WarehouseStockItem = {
  productId: string;
  name: string;
  sku: string | null;
  unit: string;
  category: { id: string; name: string };
  quantity: number;
  isActive: boolean;
};

// --- Products ---

export type ProductListItem = {
  id: string;
  name: string;
  sku: string | null;
  unit: string;
  category: { id: string; name: string };
  stockCount: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ProductStock = {
  warehouse: WarehouseRef;
  quantity: number;
  initialQuantity: number;
};

export type ProductTotals = {
  issued: number;
  returned: number;
  restocked: number;
  transferredOut: number;
  transferredIn: number;
};

export type ProductCard = ProductListItem & {
  totalStock: number;
  stocks: ProductStock[];
  totals: ProductTotals;
};

export type ProductCreateInput = {
  name: string;
  sku?: string;
  categoryId: string;
  unit: string;
  warehouseId: string;
  initialStock: number;
};

export type ProductUpdateInput = {
  name?: string;
  sku?: string;
  categoryId?: string;
  unit?: string;
  isActive?: boolean;
};

// --- Operations ---

export type Operation = {
  id: string;
  idempotencyKey: string;
  type: OperationType;
  productId: string;
  product?: { id: string; name: string } | undefined;
  userId: string;
  user?: { id: string; displayName: string } | undefined;
  warehouseId: string;
  warehouse?: WarehouseRef | undefined;
  targetWarehouseId: string | null;
  targetWarehouse: WarehouseRef | null;
  recipientName: string | null;
  quantity: number;
  comment: string | null;
  createdAt: string;
};

export type OperationInput = {
  productId: string;
  warehouseId: string;
  quantity: number;
  recipientName?: string;
  comment?: string;
};

export type TransferInput = {
  productId: string;
  warehouseId: string;
  targetWarehouseId: string;
  quantity: number;
  comment?: string;
};

// --- Dashboard ---

export type DashboardSummary = {
  totalProducts: number;
  activeProducts: number;
  totalWarehouses: number;
  totalStockUnits: number;
  outOfStock: number;
  operationsByType: Record<OperationType, number>;
  lastUpdatedAt: string;
};

export type TopIssuedItem = {
  productId: string;
  name: string;
  issuedTotal: number;
  returnTotal: number;
};

export type DashboardPeriod = '24h' | '7d' | '30d' | 'all';
