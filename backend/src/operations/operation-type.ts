export const OperationType = {
  Issue: 'issue',
  Return: 'return',
  Restock: 'restock',
} as const;

export type OperationType = (typeof OperationType)[keyof typeof OperationType];
