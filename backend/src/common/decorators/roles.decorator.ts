import { SetMetadata } from '@nestjs/common';
import { RoleName } from '../types/role-name';

export const ROLES_KEY = 'roles';

/** Ограничивает endpoint набором ролей (проверяется RolesGuard). */
export const Roles = (...roles: RoleName[]): MethodDecorator & ClassDecorator =>
  SetMetadata(ROLES_KEY, roles);
