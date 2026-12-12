import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/sequelize';
import { User } from '../../entities/user';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { AuthenticatedUser, JwtPayload } from '../types/authenticated-user';

type RequestWithUser = {
  headers: Record<string, string | undefined>;
  user?: AuthenticatedUser;
};

/** Проверяет access-токен, активность пользователя (C9) и прикрепляет пользователя к запросу. */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    @InjectModel(User) private readonly userModel: typeof User,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const header = request.headers['authorization'];
    if (!header || !header.startsWith('Bearer ')) {
      throw new UnauthorizedException({ error: 'unauthorized', message: 'Требуется авторизация' });
    }

    const token = header.slice('Bearer '.length);
    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(token);
    } catch {
      throw new UnauthorizedException({
        error: 'unauthorized',
        message: 'Токен невалиден или истёк',
      });
    }

    const user = await this.userModel.findByPk(payload.sub);
    if (!user) {
      throw new UnauthorizedException({ error: 'unauthorized', message: 'Пользователь не найден' });
    }
    if (!user.isActive) {
      throw new ForbiddenException({
        error: 'user_inactive',
        message: 'Пользователь деактивирован',
      });
    }

    request.user = { id: user.id, username: user.username, role: payload.role };
    return true;
  }
}
