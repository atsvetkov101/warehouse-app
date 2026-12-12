import { RoleName } from './role-name';

/** Пользователь, извлечённый из access-токена и прикреплённый к запросу. */
export type AuthenticatedUser = {
  readonly id: string;
  readonly username: string;
  readonly role: RoleName;
};

/** Payload access/refresh JWT. */
export type JwtPayload = {
  readonly sub: string;
  readonly username: string;
  readonly role: RoleName;
};
