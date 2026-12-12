import type { ReactNode } from 'react';

export type BadgeVariant =
  | 'default'
  | 'success'
  | 'danger'
  | 'muted'
  | 'issue'
  | 'return'
  | 'restock';

type BadgeProps = {
  variant?: BadgeVariant;
  children: ReactNode;
};

export function Badge({ variant = 'default', children }: BadgeProps) {
  const className = variant === 'default' ? 'badge' : `badge badge--${variant}`;
  return <span className={className}>{children}</span>;
}
