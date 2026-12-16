import { Product } from '../entities/product';
import { Stock } from '../entities/stock';

export type ProductCategoryRef = {
  id: string;
  name: string;
};

export type ProductListItemDto = {
  id: string;
  name: string;
  sku: string | null;
  unit: string;
  category: ProductCategoryRef;
  stockCount: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ProductStockDto = {
  warehouse: { id: string; name: string; code: string };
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

export type ProductCardDto = ProductListItemDto & {
  totalStock: number;
  stocks: ProductStockDto[];
  totals: ProductTotals;
};

function categoryRef(product: Product): ProductCategoryRef {
  if (product.category) {
    return { id: product.category.id, name: product.category.name };
  }
  return { id: product.categoryId, name: '' };
}

/** Позиция каталога. `stockCount` вычисляется по складу или суммарно. */
export function toProductListItem(product: Product, stockCount: number): ProductListItemDto {
  return {
    id: product.id,
    name: product.name,
    sku: product.sku,
    unit: product.unit,
    category: categoryRef(product),
    stockCount,
    isActive: product.isActive,
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
  };
}

/** Остаток товара на складе. */
export function toProductStock(stock: Stock): ProductStockDto {
  return {
    warehouse: {
      id: stock.warehouse?.id ?? stock.warehouseId,
      name: stock.warehouse?.name ?? '',
      code: stock.warehouse?.code ?? '',
    },
    quantity: stock.quantity,
    initialQuantity: stock.initialQuantity,
  };
}

/** Карточка товара: + totalStock, остатки по складам и сводка по операциям. */
export function toProductCard(
  product: Product,
  totalStock: number,
  stocks: ProductStockDto[],
  totals: ProductTotals,
): ProductCardDto {
  return {
    ...toProductListItem(product, totalStock),
    totalStock,
    stocks,
    totals,
  };
}
