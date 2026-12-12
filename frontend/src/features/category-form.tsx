import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ApiErrorClass } from '../api/client';
import { Button } from '../components/button';
import { Field } from '../components/field';
import { useCreateCategory, useUpdateCategory } from '../hooks/use-categories';
import type { Category, CategoryInput } from '../types/api';

const categoryFormSchema = z.object({
  name: z.string().trim().min(1, 'Введите название').max(64, 'Слишком длинное название'),
  description: z.string().trim().max(255, 'Слишком длинное описание'),
});

type CategoryFormValues = z.infer<typeof categoryFormSchema>;

type CategoryFormProps = {
  mode: 'create' | 'edit';
  category?: Category | undefined;
  onSuccess: () => void;
  onCancel: () => void;
};

function mapCategoryError(error: unknown): string {
  if (error instanceof ApiErrorClass) {
    if (error.body.error === 'category_taken') return 'Категория с таким названием уже существует';
    return error.body.message;
  }
  return 'Не удалось сохранить категорию';
}

export function CategoryForm({ mode, category, onSuccess, onCancel }: CategoryFormProps) {
  const createCategory = useCreateCategory();
  const updateCategory = useUpdateCategory();
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: {
      name: category?.name ?? '',
      description: category?.description ?? '',
    },
  });

  const isSubmitting = createCategory.isPending || updateCategory.isPending;

  async function onSubmit(values: CategoryFormValues) {
    setFormError(null);
    const description = values.description.trim();
    const input: CategoryInput = {
      name: values.name.trim(),
      ...(description ? { description } : {}),
    };
    try {
      if (mode === 'create') {
        await createCategory.mutateAsync(input);
      } else {
        if (!category) return;
        await updateCategory.mutateAsync({ id: category.id, input });
      }
      onSuccess();
    } catch (error) {
      setFormError(mapCategoryError(error));
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      {formError ? <div className="form-error">{formError}</div> : null}
      <Field label="Название" htmlFor="category-name" error={errors.name?.message}>
        <input id="category-name" className="input" {...register('name')} />
      </Field>
      <Field label="Описание" htmlFor="category-description" error={errors.description?.message}>
        <textarea id="category-description" className="textarea" {...register('description')} />
      </Field>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <Button variant="secondary" onClick={onCancel} disabled={isSubmitting}>
          Отмена
        </Button>
        <Button type="submit" variant="primary" isLoading={isSubmitting}>
          {mode === 'create' ? 'Создать' : 'Сохранить'}
        </Button>
      </div>
    </form>
  );
}
