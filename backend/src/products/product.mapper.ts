import { Product } from '../entities/product';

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

export type ProductTotals = {
  issued: number;
  returned: number;
  restocked: number;
};

export type ProductCardDto = ProductListItemDto & {
  initialStock: number;
  totals: ProductTotals;
};

function categoryRef(product: Product): ProductCategoryRef {
  if (product.category) {
    return { id: product.category.id, name: product.category.name };
  }
  return { id: product.categoryId, name: '' };
}

/** Позиция каталога (без внутреннего initialStock). */
export function toProductListItem(product: Product): ProductListItemDto {
  return {
    id: product.id,
    name: product.name,
    sku: product.sku,
    unit: product.unit,
    category: categoryRef(product),
    stockCount: product.stockCount,
    isActive: product.isActive,
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
  };
}

/** Карточка товара: + initialStock и сводка по операциям. */
export function toProductCard(product: Product, totals: ProductTotals): ProductCardDto {
  return {
    ...toProductListItem(product),
    initialStock: product.initialStock,
    totals,
  };
}
