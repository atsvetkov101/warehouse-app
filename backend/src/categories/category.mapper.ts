import { Category } from '../entities/category';

export type CategoryDto = {
  id: string;
  name: string;
  description: string | null;
  productCount: number;
  createdAt: string;
};

/** Приводит модель Category к контрактному виду specs/02-api.md. */
export function toCategoryDto(category: Category, productCount: number): CategoryDto {
  return {
    id: category.id,
    name: category.name,
    description: category.description,
    productCount,
    createdAt: category.createdAt.toISOString(),
  };
}
