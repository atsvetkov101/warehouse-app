import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { ApiErrorClass } from '../api/client';
import { Button } from '../components/button';
import { Field } from '../components/field';
import { useCategories } from '../hooks/use-categories';
import { useCreateProduct, useUpdateProduct } from '../hooks/use-products';
import { useWarehouseStore } from '../stores/warehouse-store';
import type {
  ProductCard,
  ProductCreateInput,
  ProductListItem,
  ProductUpdateInput,
} from '../types/api';
import { WarehouseSelect } from './warehouse-select';

const productFormSchema = z.object({
  name: z.string().trim().min(1, 'Введите название').max(128, 'Слишком длинное название'),
  sku: z.string().trim().max(64, 'Слишком длинный артикул'),
  categoryId: z.string().min(1, 'Выберите категорию'),
  unit: z.string().trim().min(1, 'Введите единицу').max(16, 'Слишком длинная единица'),
  warehouseId: z.string(),
  initialStock: z
    .number({ invalid_type_error: 'Введите число' })
    .int('Целое число')
    .min(0, 'Не может быть отрицательным'),
  isActive: z.boolean(),
});

type ProductFormValues = z.infer<typeof productFormSchema>;

type ProductFormProps = {
  mode: 'create' | 'edit';
  product?: ProductCard | ProductListItem | undefined;
  onSuccess: () => void;
  onCancel?: (() => void) | undefined;
};

function mapProductError(error: unknown): string {
  if (error instanceof ApiErrorClass) {
    if (error.body.error === 'sku_taken') return 'Такой артикул уже занят';
    if (error.body.error === 'not_found') return 'Категория или склад не найдены';
    return error.body.message;
  }
  return 'Не удалось сохранить товар';
}

export function ProductForm({ mode, product, onSuccess, onCancel }: ProductFormProps) {
  const { data: categoriesData, isLoading: categoriesLoading } = useCategories({ pageSize: 100 });
  const createProduct = useCreateProduct();
  const updateProduct = useUpdateProduct();
  const activeWarehouseId = useWarehouseStore((state) => state.warehouseId);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    setError,
    clearErrors,
    formState: { errors },
  } = useForm<ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    defaultValues: {
      name: product?.name ?? '',
      sku: product?.sku ?? '',
      categoryId: product?.category.id ?? '',
      unit: product?.unit ?? 'шт',
      warehouseId: mode === 'create' ? (activeWarehouseId ?? '') : '',
      initialStock: 0,
      isActive: product?.isActive ?? true,
    },
  });

  const isSubmitting = createProduct.isPending || updateProduct.isPending;

  async function onSubmit(values: ProductFormValues) {
    setFormError(null);
    clearErrors('warehouseId');
    const sku = values.sku.trim();
    if (mode === 'create' && values.warehouseId.length === 0) {
      setError('warehouseId', { message: 'Выберите склад' });
      return;
    }
    try {
      if (mode === 'create') {
        const payload: ProductCreateInput = {
          name: values.name.trim(),
          categoryId: values.categoryId,
          unit: values.unit.trim(),
          warehouseId: values.warehouseId,
          initialStock: values.initialStock,
          ...(sku ? { sku } : {}),
        };
        await createProduct.mutateAsync(payload);
      } else {
        const payload: ProductUpdateInput = {
          name: values.name.trim(),
          categoryId: values.categoryId,
          unit: values.unit.trim(),
          isActive: values.isActive,
          ...(sku ? { sku } : {}),
        };
        if (!product) return;
        await updateProduct.mutateAsync({ id: product.id, input: payload });
      }
      onSuccess();
    } catch (error) {
      setFormError(mapProductError(error));
    }
  }

  const categories = categoriesData?.items ?? [];

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      {formError ? <div className="form-error">{formError}</div> : null}
      <Field label="Название" htmlFor="product-name" error={errors.name?.message}>
        <input id="product-name" className="input" {...register('name')} />
      </Field>
      <Field label="Артикул (SKU)" htmlFor="product-sku" error={errors.sku?.message}>
        <input id="product-sku" className="input" {...register('sku')} />
      </Field>
      <Field label="Категория" htmlFor="product-category" error={errors.categoryId?.message}>
        <select
          id="product-category"
          className="select"
          disabled={categoriesLoading}
          {...register('categoryId')}
        >
          <option value="">— выберите —</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Единица измерения" htmlFor="product-unit" error={errors.unit?.message}>
        <input id="product-unit" className="input" {...register('unit')} />
      </Field>
      {mode === 'create' ? (
        <>
          <Field label="Склад" htmlFor="product-warehouse" error={errors.warehouseId?.message}>
            <Controller
              control={control}
              name="warehouseId"
              render={({ field }) => (
                <WarehouseSelect
                  id="product-warehouse"
                  value={field.value}
                  onChange={field.onChange}
                />
              )}
            />
          </Field>
          <Field
            label="Начальный остаток"
            htmlFor="product-initial"
            error={errors.initialStock?.message}
          >
            <input
              id="product-initial"
              className="input"
              type="number"
              min={0}
              step={1}
              {...register('initialStock', { valueAsNumber: true })}
            />
          </Field>
        </>
      ) : (
        <div className="field">
          <label className="field__label" htmlFor="product-active">
            <input id="product-active" type="checkbox" {...register('isActive')} /> Активен
          </label>
          <span className="muted">
            Остаток и начальный остаток не редактируются — они меняются только операциями.
          </span>
        </div>
      )}
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        {onCancel ? (
          <Button variant="secondary" onClick={onCancel} disabled={isSubmitting}>
            Отмена
          </Button>
        ) : null}
        <Button type="submit" variant="primary" isLoading={isSubmitting}>
          {mode === 'create' ? 'Создать' : 'Сохранить'}
        </Button>
      </div>
    </form>
  );
}
