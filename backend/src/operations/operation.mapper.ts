import { Operation } from '../entities/operation';
import { OperationType } from './operation-type';

export type OperationDto = {
  id: string;
  idempotencyKey: string;
  type: OperationType;
  productId: string;
  product?: { id: string; name: string };
  userId: string;
  user?: { id: string; displayName: string };
  recipientName: string | null;
  quantity: number;
  comment: string | null;
  createdAt: string;
};

/** Приводит модель Operation к контрактному виду specs/02-api.md. */
export function toOperationDto(operation: Operation): OperationDto {
  const dto: OperationDto = {
    id: operation.id,
    idempotencyKey: operation.idempotencyKey,
    type: operation.type,
    productId: operation.productId,
    userId: operation.userId,
    recipientName: operation.recipientName,
    quantity: operation.quantity,
    comment: operation.comment,
    createdAt: operation.createdAt.toISOString(),
  };
  if (operation.product) {
    dto.product = { id: operation.product.id, name: operation.product.name };
  }
  if (operation.user) {
    dto.user = { id: operation.user.id, displayName: operation.user.displayName };
  }
  return dto;
}
