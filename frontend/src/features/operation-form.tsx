import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { ApiErrorClass } from '../api/client';
import { Button } from '../components/button';
import { Field } from '../components/field';
import { Modal } from '../components/modal';
import { useToast } from '../components/toast';
import { useIssue, useRestock, useReturn, useTransfer } from '../hooks/use-operations';
import { useWarehouses } from '../hooks/use-warehouses';
import { makeIdempotencyKey } from '../lib/idempotency';
import { OperationType } from '../types/api';
import type { OperationInput, TransferInput } from '../types/api';
import { WarehouseSelect } from './warehouse-select';

type OperationFormProps = {
  kind: OperationType;
  productId: string;
  productName: string;
  /** Склад по умолчанию (активный склад интерфейса). */
  defaultWarehouseId?: string | null | undefined;
  onClose: () => void;
  onSuccess?: (() => void) | undefined;
};

const TITLES: Record<OperationType, string> = {
  [OperationType.Issue]: 'Выдать товар',
  [OperationType.Return]: 'Вернуть товар',
  [OperationType.Restock]: 'Дозагрузить товар',
  [OperationType.Transfer]: 'Переместить товар',
};

const CONFIRM_LABELS: Record<OperationType, string> = {
  [OperationType.Issue]: 'Выдать',
  [OperationType.Return]: 'Вернуть',
  [OperationType.Restock]: 'Дозагрузить',
  [OperationType.Transfer]: 'Переместить',
};

function buildSchema(kind: OperationType) {
  return z
    .object({
      quantity: z
        .number({ invalid_type_error: 'Введите число' })
        .int('Целое число')
        .positive('Количество должно быть больше нуля'),
      recipientName:
        kind === OperationType.Issue
          ? z.string().trim().min(1, 'Укажите получателя').max(128, 'Слишком длинное имя')
          : z.string().trim().max(128, 'Слишком длинное имя'),
      comment: z.string().trim().max(500, 'Слишком длинный комментарий'),
      warehouseId: z
        .string()
        .min(1, kind === OperationType.Transfer ? 'Выберите склад-источник' : 'Выберите склад'),
      targetWarehouseId: z.string(),
    })
    .superRefine((values, ctx) => {
      if (kind !== OperationType.Transfer) return;
      if (values.targetWarehouseId.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['targetWarehouseId'],
          message: 'Выберите склад-получатель',
        });
      } else if (values.targetWarehouseId === values.warehouseId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['targetWarehouseId'],
          message: 'Склад-получатель должен отличаться от источника',
        });
      }
    });
}

type OperationFormValues = z.infer<ReturnType<typeof buildSchema>>;

export function OperationForm({
  kind,
  productId,
  productName,
  defaultWarehouseId,
  onClose,
  onSuccess,
}: OperationFormProps) {
  const toast = useToast();
  const issue = useIssue();
  const ret = useReturn();
  const restock = useRestock();
  const transfer = useTransfer();
  const warehousesQuery = useWarehouses({ pageSize: 100, isActive: true });
  const warehouses = warehousesQuery.data?.items ?? [];
  const isTransfer = kind === OperationType.Transfer;

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [stockError, setStockError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Ключ живёт в state формы: генерируется при открытии, не меняется при ошибке,
  // сбрасывается вместе с закрытием формы (новый ключ при повторном открытии).
  const idempotencyKeyRef = useRef(makeIdempotencyKey());
  // Защита от двойного submit до перерисовки кнопки в disabled.
  const submittingRef = useRef(false);
  const initializedRef = useRef(false);

  const schema = useMemo(() => buildSchema(kind), [kind]);

  const {
    register,
    control,
    handleSubmit,
    watch,
    getValues,
    setValue,
    formState: { errors },
  } = useForm<OperationFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      quantity: 1,
      recipientName: '',
      comment: '',
      warehouseId: '',
      targetWarehouseId: '',
    },
  });

  // Инициализируем склад-источник, когда список складов загружен.
  useEffect(() => {
    if (initializedRef.current || warehouses.length === 0) return;
    initializedRef.current = true;
    const first = warehouses[0];
    const preferred =
      defaultWarehouseId && warehouses.some((warehouse) => warehouse.id === defaultWarehouseId)
        ? defaultWarehouseId
        : first?.id;
    if (preferred) setValue('warehouseId', preferred);
  }, [warehouses, defaultWarehouseId, setValue]);

  // При смене источника сбрасываем получателя, если он совпал с источником.
  const sourceId = watch('warehouseId');
  useEffect(() => {
    if (!isTransfer) return;
    const target = getValues('targetWarehouseId');
    if (target && target === sourceId) setValue('targetWarehouseId', '');
  }, [isTransfer, sourceId, getValues, setValue]);

  const targetId = watch('targetWarehouseId');
  const canSubmit = !isTransfer || targetId.length > 0;

  async function onSubmit(values: OperationFormValues) {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    setStockError(null);
    setFormError(null);

    const recipient = values.recipientName.trim();
    const comment = values.comment.trim();

    try {
      if (isTransfer) {
        const input: TransferInput = {
          productId,
          warehouseId: values.warehouseId,
          targetWarehouseId: values.targetWarehouseId,
          quantity: values.quantity,
          ...(comment ? { comment } : {}),
        };
        await transfer.mutateAsync({ input, idempotencyKey: idempotencyKeyRef.current });
      } else {
        const input: OperationInput = {
          productId,
          warehouseId: values.warehouseId,
          quantity: values.quantity,
          ...(recipient ? { recipientName: recipient } : {}),
          ...(comment ? { comment } : {}),
        };
        const mutation =
          kind === OperationType.Issue ? issue : kind === OperationType.Return ? ret : restock;
        await mutation.mutateAsync({ input, idempotencyKey: idempotencyKeyRef.current });
      }
      onSuccess?.();
      onClose();
    } catch (error) {
      if (error instanceof ApiErrorClass && error.body.error === 'insufficient_stock') {
        const details = error.body.details;
        const available =
          typeof details?.['available'] === 'number' ? details['available'] : undefined;
        const requested =
          typeof details?.['requested'] === 'number' ? details['requested'] : values.quantity;
        const warehouseId =
          typeof details?.['warehouseId'] === 'string' ? details['warehouseId'] : undefined;
        const warehouseName = warehouseId
          ? warehouses.find((warehouse) => warehouse.id === warehouseId)?.name
          : undefined;
        setStockError(
          `Недостаточно товара${warehouseName ? ` на складе «${warehouseName}»` : ''}: доступно ${
            available ?? '—'
          }, запрошено ${requested}`,
        );
      } else if (error instanceof ApiErrorClass && error.body.error === 'product_inactive') {
        setFormError('Товар неактивен — операция недоступна');
      } else if (error instanceof ApiErrorClass && error.body.error === 'warehouse_inactive') {
        setFormError('Склад неактивен — операция недоступна');
      } else {
        const message =
          error instanceof ApiErrorClass ? error.body.message : 'Не удалось выполнить операцию';
        setFormError(message);
        toast.show(message, 'error');
      }
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <Modal title={TITLES[kind]} onClose={onClose}>
      <p className="muted" style={{ marginTop: 0 }}>
        Товар: {productName}
      </p>
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        {formError ? <div className="form-error">{formError}</div> : null}
        {stockError ? <div className="form-error">{stockError}</div> : null}
        <Field
          label={isTransfer ? 'Склад-источник' : 'Склад'}
          htmlFor="op-warehouse"
          error={errors.warehouseId?.message}
        >
          <Controller
            control={control}
            name="warehouseId"
            render={({ field }) => (
              <WarehouseSelect
                id="op-warehouse"
                warehouses={warehouses}
                disabled={warehousesQuery.isLoading}
                value={field.value}
                onChange={field.onChange}
              />
            )}
          />
        </Field>
        {isTransfer ? (
          <Field
            label="Склад-получатель"
            htmlFor="op-target-warehouse"
            error={errors.targetWarehouseId?.message}
          >
            <Controller
              control={control}
              name="targetWarehouseId"
              render={({ field }) => (
                <WarehouseSelect
                  id="op-target-warehouse"
                  warehouses={warehouses}
                  excludeId={sourceId}
                  disabled={warehousesQuery.isLoading}
                  value={field.value}
                  onChange={field.onChange}
                />
              )}
            />
          </Field>
        ) : null}
        <Field label="Количество" htmlFor="op-quantity" error={errors.quantity?.message}>
          <input
            id="op-quantity"
            className="input"
            type="number"
            min={1}
            step={1}
            {...register('quantity', { valueAsNumber: true })}
          />
        </Field>
        {!isTransfer ? (
          <Field
            label={kind === OperationType.Issue ? 'Получатель' : 'Получатель (необязательно)'}
            htmlFor="op-recipient"
            error={errors.recipientName?.message}
          >
            <input id="op-recipient" className="input" {...register('recipientName')} />
          </Field>
        ) : null}
        <Field label="Комментарий" htmlFor="op-comment" error={errors.comment?.message}>
          <textarea id="op-comment" className="textarea" {...register('comment')} />
        </Field>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Отмена
          </Button>
          <Button type="submit" variant="primary" disabled={!canSubmit} isLoading={isSubmitting}>
            {CONFIRM_LABELS[kind]}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
