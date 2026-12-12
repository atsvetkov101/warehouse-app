import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ApiErrorClass } from '../api/client';
import { Button } from '../components/button';
import { Field } from '../components/field';
import { Modal } from '../components/modal';
import { useToast } from '../components/toast';
import { useIssue, useRestock, useReturn } from '../hooks/use-operations';
import { makeIdempotencyKey } from '../lib/idempotency';
import { OperationType } from '../types/api';
import type { OperationInput } from '../types/api';

type OperationFormProps = {
  kind: OperationType;
  productId: string;
  productName: string;
  onClose: () => void;
  onSuccess?: (() => void) | undefined;
};

const TITLES: Record<OperationType, string> = {
  [OperationType.Issue]: 'Выдать товар',
  [OperationType.Return]: 'Вернуть товар',
  [OperationType.Restock]: 'Дозагрузить товар',
};

const CONFIRM_LABELS: Record<OperationType, string> = {
  [OperationType.Issue]: 'Выдать',
  [OperationType.Return]: 'Вернуть',
  [OperationType.Restock]: 'Дозагрузить',
};

function buildSchema(kind: OperationType) {
  return z.object({
    quantity: z
      .number({ invalid_type_error: 'Введите число' })
      .int('Целое число')
      .positive('Количество должно быть больше нуля'),
    recipientName:
      kind === OperationType.Issue
        ? z.string().trim().min(1, 'Укажите получателя').max(128, 'Слишком длинное имя')
        : z.string().trim().max(128, 'Слишком длинное имя'),
    comment: z.string().trim().max(500, 'Слишком длинный комментарий'),
  });
}

type OperationFormValues = z.infer<ReturnType<typeof buildSchema>>;

export function OperationForm({
  kind,
  productId,
  productName,
  onClose,
  onSuccess,
}: OperationFormProps) {
  const toast = useToast();
  const issue = useIssue();
  const ret = useReturn();
  const restock = useRestock();
  const mutation =
    kind === OperationType.Issue ? issue : kind === OperationType.Return ? ret : restock;

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [stockError, setStockError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Ключ живёт в state формы: генерируется при открытии, не меняется при ошибке,
  // сбрасывается вместе с закрытием формы (новый ключ при повторном открытии).
  const idempotencyKeyRef = useRef(makeIdempotencyKey());
  // Защита от двойного submit до перерисовки кнопки в disabled.
  const submittingRef = useRef(false);

  const schema = useMemo(() => buildSchema(kind), [kind]);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<OperationFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { quantity: 1, recipientName: '', comment: '' },
  });

  async function onSubmit(values: OperationFormValues) {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    setStockError(null);
    setFormError(null);

    const recipient = values.recipientName.trim();
    const comment = values.comment.trim();
    const input: OperationInput = {
      productId,
      quantity: values.quantity,
      ...(recipient ? { recipientName: recipient } : {}),
      ...(comment ? { comment } : {}),
    };

    try {
      await mutation.mutateAsync({ input, idempotencyKey: idempotencyKeyRef.current });
      onSuccess?.();
      onClose();
    } catch (error) {
      if (error instanceof ApiErrorClass && error.body.error === 'insufficient_stock') {
        const details = error.body.details;
        const available =
          typeof details?.['available'] === 'number' ? details['available'] : undefined;
        const requested =
          typeof details?.['requested'] === 'number' ? details['requested'] : values.quantity;
        setStockError(`Недостаточно товара: доступно ${available ?? '—'}, запрошено ${requested}`);
      } else if (error instanceof ApiErrorClass && error.body.error === 'product_inactive') {
        setFormError('Товар неактивен — операция недоступна');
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
        <Field
          label={kind === OperationType.Issue ? 'Получатель' : 'Получатель (необязательно)'}
          htmlFor="op-recipient"
          error={errors.recipientName?.message}
        >
          <input id="op-recipient" className="input" {...register('recipientName')} />
        </Field>
        <Field label="Комментарий" htmlFor="op-comment" error={errors.comment?.message}>
          <textarea id="op-comment" className="textarea" {...register('comment')} />
        </Field>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Отмена
          </Button>
          <Button type="submit" variant="primary" isLoading={isSubmitting}>
            {CONFIRM_LABELS[kind]}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
