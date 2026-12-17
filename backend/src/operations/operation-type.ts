export const OperationType = {
  Issue: 'issue',
  Return: 'return',
  Restock: 'restock',
  Transfer: 'transfer',
} as const;

export type OperationType = (typeof OperationType)[keyof typeof OperationType];

export const OPERATION_TYPES = ['issue', 'return', 'restock', 'transfer'] as const;
