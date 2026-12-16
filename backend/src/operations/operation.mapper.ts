import { Operation } from '../entities/operation';
import { OperationType } from './operation-type';

export type OperationWarehouseRef = {
  id: string;
  name: string;
  code: string;
};

export type OperationDto = {
  id: string;
  idempotencyKey: string;
  type: OperationType;
  productId: string;
  product?: { id: string; name: string };
  userId: string;
  user?: { id: string; displayName: string };
  warehouseId: string;
  warehouse?: OperationWarehouseRef;
  targetWarehouseId: string | null;
  targetWarehouse: OperationWarehouseRef | null;
  recipientName: string | null;
  quantity: number;
  comment: string | null;
  createdAt: string;
};

function warehouseRef(warehouse: {
  id: string;
  name: string;
  code: string;
}): OperationWarehouseRef {
  return { id: warehouse.id, name: warehouse.name, code: warehouse.code };
}

/** Приводит модель Operation к контрактному виду specs/v2/02-api.md. */
export function toOperationDto(operation: Operation): OperationDto {
  const dto: OperationDto = {
    id: operation.id,
    idempotencyKey: operation.idempotencyKey,
    type: operation.type,
    productId: operation.productId,
    userId: operation.userId,
    warehouseId: operation.warehouseId,
    targetWarehouseId: operation.targetWarehouseId,
    targetWarehouse: operation.targetWarehouse ? warehouseRef(operation.targetWarehouse) : null,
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
  if (operation.warehouse) {
    dto.warehouse = warehouseRef(operation.warehouse);
  }
  return dto;
}
