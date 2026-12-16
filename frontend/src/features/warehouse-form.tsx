import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ApiErrorClass } from '../api/client';
import { Button } from '../components/button';
import { Field } from '../components/field';
import { useCreateWarehouse, useUpdateWarehouse } from '../hooks/use-warehouses';
import type { Warehouse, WarehouseInput } from '../types/api';

const warehouseFormSchema = z.object({
  name: z.string().trim().min(1, 'Введите название').max(64, 'Слишком длинное название'),
  code: z.string().trim().min(1, 'Введите код').max(16, 'Слишком длинный код'),
  address: z.string().trim().max(255, 'Слишком длинный адрес'),
});

type WarehouseFormValues = z.infer<typeof warehouseFormSchema>;

type WarehouseFormProps = {
  mode: 'create' | 'edit';
  warehouse?: Warehouse | undefined;
  onSuccess: () => void;
  onCancel: () => void;
};

function mapWarehouseError(error: unknown): string {
  if (error instanceof ApiErrorClass) {
    if (error.body.error === 'warehouse_taken') return 'Название или код склада уже заняты';
    if (error.body.error === 'not_found') return 'Склад не найден';
    return error.body.message;
  }
  return 'Не удалось сохранить склад';
}

export function WarehouseForm({ mode, warehouse, onSuccess, onCancel }: WarehouseFormProps) {
  const createWarehouse = useCreateWarehouse();
  const updateWarehouse = useUpdateWarehouse();
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<WarehouseFormValues>({
    resolver: zodResolver(warehouseFormSchema),
    defaultValues: {
      name: warehouse?.name ?? '',
      code: warehouse?.code ?? '',
      address: warehouse?.address ?? '',
    },
  });

  const isSubmitting = createWarehouse.isPending || updateWarehouse.isPending;

  async function onSubmit(values: WarehouseFormValues) {
    setFormError(null);
    const address = values.address.trim();
    const input: WarehouseInput = {
      name: values.name.trim(),
      code: values.code.trim().toUpperCase(),
      ...(address ? { address } : {}),
    };
    try {
      if (mode === 'create') {
        await createWarehouse.mutateAsync(input);
      } else {
        if (!warehouse) return;
        await updateWarehouse.mutateAsync({ id: warehouse.id, input });
      }
      onSuccess();
    } catch (error) {
      setFormError(mapWarehouseError(error));
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      {formError ? <div className="form-error">{formError}</div> : null}
      <Field label="Название" htmlFor="warehouse-name" error={errors.name?.message}>
        <input id="warehouse-name" className="input" {...register('name')} />
      </Field>
      <Field label="Код" htmlFor="warehouse-code" error={errors.code?.message}>
        <input id="warehouse-code" className="input" {...register('code')} />
      </Field>
      <Field label="Адрес" htmlFor="warehouse-address" error={errors.address?.message}>
        <textarea id="warehouse-address" className="textarea" {...register('address')} />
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
