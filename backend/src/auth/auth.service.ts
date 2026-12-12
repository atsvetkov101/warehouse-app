import { Injectable, UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { User } from '../entities/user';
import * as bcrypt from 'bcryptjs';

export type LoginBody = { username: string; password: string };
export type RefreshBody = { refreshToken: string };

/**
 * Каркасная реализация аутентификации.
 * JWT-токены и refresh-логика — в следующей итерации.
 */
@Injectable()
export class AuthService {
  constructor(@InjectModel(User) private readonly userModel: typeof User) {}

  async login(username: string, password: string) {
    const user = await this.userModel.findOne({ where: { username } });
    if (!user) {
      throw new UnauthorizedException({ error: 'unauthorized', message: 'Неверный логин/пароль' });
    }
    if (!user.isActive) {
      throw new ForbiddenException({
        error: 'user_inactive',
        message: 'Пользователь деактивирован',
      });
    }
    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      throw new UnauthorizedException({ error: 'unauthorized', message: 'Неверный логин/пароль' });
    }
    return {
      accessToken: `skeleton-access-${user.id}`,
      refreshToken: `skeleton-refresh-${user.id}`,
      user: { id: user.id, username: user.username, displayName: user.displayName, role: 'admin' },
    };
  }

  async refresh(refreshToken: string) {
    if (!refreshToken) {
      throw new UnauthorizedException({
        error: 'unauthorized',
        message: 'Refresh токен невалиден',
      });
    }
    return { accessToken: 'skeleton-access', refreshToken: 'skeleton-refresh-rotated' };
  }

  async me(userId?: { id: string }) {
    if (!userId) {
      throw new UnauthorizedException({ error: 'unauthorized', message: 'Нет токена' });
    }
    const user = await this.userModel.findByPk(userId.id);
    if (!user) {
      throw new UnauthorizedException({ error: 'unauthorized', message: 'Пользователь не найден' });
    }
    return {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      role: 'admin',
      isActive: user.isActive,
    };
  }
}
