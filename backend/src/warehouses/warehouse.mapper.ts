import { Stock } from '../entities/stock';
import { Warehouse } from '../entities/warehouse';

export type WarehouseAggregates = {
  totalStockUnits: number;
  productCount: number;
};

export type WarehouseDto = {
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

export type WarehouseStockCategoryRef = {
  id: string;
  name: string;
};

export type WarehouseStockItemDto = {
  productId: string;
  name: string;
  sku: string | null;
  unit: string;
  category: WarehouseStockCategoryRef;
  quantity: number;
  isActive: boolean;
};

/** Приводит модель Warehouse к контрактному виду specs/v2/02-api.md. */
export function toWarehouseDto(
  warehouse: Warehouse,
  aggregates: WarehouseAggregates,
): WarehouseDto {
  return {
    id: warehouse.id,
    name: warehouse.name,
    code: warehouse.code,
    address: warehouse.address,
    isActive: warehouse.isActive,
    totalStockUnits: aggregates.totalStockUnits,
    productCount: aggregates.productCount,
    createdAt: warehouse.createdAt.toISOString(),
    updatedAt: warehouse.updatedAt.toISOString(),
  };
}

/** Приводит строку остатка (со вложенным товаром) к элементу списка остатков склада. */
export function toWarehouseStockItem(stock: Stock): WarehouseStockItemDto {
  const product = stock.product;
  return {
    productId: stock.productId,
    name: product?.name ?? '',
    sku: product?.sku ?? null,
    unit: product?.unit ?? '',
    category: product?.category
      ? { id: product.category.id, name: product.category.name }
      : { id: product?.categoryId ?? '', name: '' },
    quantity: stock.quantity,
    isActive: product?.isActive ?? true,
  };
}
