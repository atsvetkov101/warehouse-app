/**
 * Типизированный API-контракт «Склад» — зеркало specs/02-api.md.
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

export type ProductCard = ProductListItem & {
  initialStock: number;
  totals: { issued: number; returned: number; restocked: number };
};

export type ProductCreateInput = {
  name: string;
  sku?: string;
  categoryId: string;
  unit: string;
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
  recipientName: string | null;
  quantity: number;
  comment: string | null;
  createdAt: string;
};

export type OperationInput = {
  productId: string;
  quantity: number;
  recipientName?: string;
  comment?: string;
};

// --- Dashboard ---

export type DashboardSummary = {
  totalProducts: number;
  activeProducts: number;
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
