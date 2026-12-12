import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { SequelizeModule } from '@nestjs/sequelize';
import { AuthModule } from './auth/auth.module';
import { CategoriesModule } from './categories/categories.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { DashboardModule } from './dashboard/dashboard.module';
import { Category } from './entities/category';
import { Operation } from './entities/operation';
import { Product } from './entities/product';
import { Role } from './entities/role';
import { User } from './entities/user';
import { OperationsModule } from './operations/operations.module';
import { ProductsModule } from './products/products.module';

const DEFAULT_DATABASE_URL = 'postgres://postgres:postgres@localhost:5432/warehouse';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    JwtModule.registerAsync({
      global: true,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_ACCESS_SECRET') ?? 'dev-access-secret',
      }),
    }),
    SequelizeModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const url = config.get<string>('DATABASE_URL') ?? DEFAULT_DATABASE_URL;
        const parsed = new URL(url);
        return {
          dialect: 'postgres' as const,
          host: parsed.hostname,
          port: Number(parsed.port) || 5432,
          username: decodeURIComponent(parsed.username),
          password: decodeURIComponent(parsed.password),
          database: parsed.pathname.replace(/^\//, ''),
          logging: false,
          models: [Role, User, Category, Product, Operation],
          synchronize: false,
          define: { underscored: true },
        };
      },
    }),
    // Модель User нужна глобальному JwtAuthGuard (проверка активности пользователя).
    SequelizeModule.forFeature([User]),
    AuthModule,
    CategoriesModule,
    ProductsModule,
    OperationsModule,
    DashboardModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
