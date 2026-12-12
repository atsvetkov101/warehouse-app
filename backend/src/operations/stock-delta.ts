import { OperationType } from './operation-type';

/** Вычисляет изменение остатка по типу операции. Чистая функция — тестируется без БД. */
export function computeStockDelta(type: OperationType, quantity: number): number {
  switch (type) {
    case OperationType.Issue:
      return -quantity;
    case OperationType.Return:
    case OperationType.Restock:
      return quantity;
  }
}
