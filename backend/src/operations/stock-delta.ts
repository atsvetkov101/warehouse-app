import { OperationType } from './operation-type';

/**
 * Изменение остатка склада по типу операции.
 * Для `transfer` возвращается дельта склада-источника (−); дельта получателя —
 * в {@link computeTransferDeltas}. Чистая функция — тестируется без БД.
 */
export function computeStockDelta(type: OperationType, quantity: number): number {
  switch (type) {
    case OperationType.Issue:
      return -quantity;
    case OperationType.Return:
    case OperationType.Restock:
      return quantity;
    case OperationType.Transfer:
      return -quantity;
  }
}

/** Дельты остатков перемещения: источник −, получатель +. */
export function computeTransferDeltas(quantity: number): { source: number; target: number } {
  return { source: -quantity, target: quantity };
}
