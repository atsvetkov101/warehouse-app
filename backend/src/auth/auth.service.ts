import { ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/sequelize';
import * as bcrypt from 'bcryptjs';
import { JwtPayload } from '../common/types/authenticated-user';
import { RoleName } from '../common/types/role-name';
import { Role } from '../entities/role';
import { User } from '../entities/user';

export type PublicUser = {
  id: string;
  username: string;
  displayName: string;
  role: RoleName;
  isActive?: boolean;
};

export type LoginResponse = {
  accessToken: string;
  refreshToken: string;
  user: PublicUser;
};

export type TokenPair = {
  accessToken: string;
  refreshToken: string;
};

const ACCESS_TTL_SECONDS = 15 * 60;
const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60;

@Injectable()
export class AuthService {
  constructor(
    @InjectModel(User) private readonly userModel: typeof User,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  async login(username: string, password: string): Promise<LoginResponse> {
    const user = await this.userModel.findOne({ where: { username }, include: [Role] });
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

    const role = this.resolveRole(user);
    const tokens = await this.issueTokens({ sub: user.id, username: user.username, role });
    return { ...tokens, user: this.toPublicUser(user, role, true) };
  }

  async refresh(refreshToken: string): Promise<TokenPair> {
    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(refreshToken, {
        secret: this.refreshSecret(),
      });
    } catch {
      throw new UnauthorizedException({
        error: 'unauthorized',
        message: 'Refresh токен невалиден или истёк',
      });
    }

    const user = await this.userModel.findByPk(payload.sub, { include: [Role] });
    if (!user) {
      throw new UnauthorizedException({ error: 'unauthorized', message: 'Пользователь не найден' });
    }
    if (!user.isActive) {
      throw new ForbiddenException({
        error: 'user_inactive',
        message: 'Пользователь деактивирован',
      });
    }

    const role = this.resolveRole(user);
    return this.issueTokens({ sub: user.id, username: user.username, role });
  }

  async me(userId: string): Promise<PublicUser> {
    const user = await this.userModel.findByPk(userId, { include: [Role] });
    if (!user) {
      throw new UnauthorizedException({ error: 'unauthorized', message: 'Пользователь не найден' });
    }
    return this.toPublicUser(user, this.resolveRole(user), true);
  }

  private async issueTokens(payload: JwtPayload): Promise<TokenPair> {
    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret: this.accessSecret(),
        expiresIn: ACCESS_TTL_SECONDS,
      }),
      this.jwtService.signAsync(payload, {
        secret: this.refreshSecret(),
        expiresIn: REFRESH_TTL_SECONDS,
      }),
    ]);
    return { accessToken, refreshToken };
  }

  private accessSecret(): string {
    return this.config.get<string>('JWT_ACCESS_SECRET') ?? 'dev-access-secret';
  }

  private refreshSecret(): string {
    return this.config.get<string>('JWT_REFRESH_SECRET') ?? 'dev-refresh-secret';
  }

  private resolveRole(user: User): RoleName {
    const name = user.role?.name;
    if (name === RoleName.Admin || name === RoleName.Employee) {
      return name;
    }
    return RoleName.Employee;
  }

  private toPublicUser(user: User, role: RoleName, withActive: boolean): PublicUser {
    const base: PublicUser = {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      role,
    };
    return withActive ? { ...base, isActive: user.isActive } : base;
  }
}
