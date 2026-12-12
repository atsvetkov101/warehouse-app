export const RoleName = {
  Admin: 'admin',
  Employee: 'employee',
} as const;

export type RoleName = (typeof RoleName)[keyof typeof RoleName];
