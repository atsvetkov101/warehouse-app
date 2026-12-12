import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Role } from './entities/role';
import { User } from './entities/user';
import { Category } from './entities/category';
import { Product } from './entities/product';
import { Operation } from './entities/operation';
import { AuthModule } from './auth/auth.module';
import { CategoriesModule } from './categories/categories.module';
import { ProductsModule } from './products/products.module';
import { OperationsModule } from './operations/operations.module';
import { DashboardModule } from './dashboard/dashboard.module';

const DEFAULT_DATABASE_URL = 'postgres://postgres:postgres@localhost:5432/warehouse';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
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
    AuthModule,
    CategoriesModule,
    ProductsModule,
    OperationsModule,
    DashboardModule,
  ],
})
export class AppModule {}
