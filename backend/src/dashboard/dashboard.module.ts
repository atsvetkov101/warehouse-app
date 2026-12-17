import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { Operation } from '../entities/operation';
import { Product } from '../entities/product';
import { Stock } from '../entities/stock';
import { User } from '../entities/user';
import { Warehouse } from '../entities/warehouse';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

@Module({
  imports: [SequelizeModule.forFeature([Product, Operation, User, Warehouse, Stock])],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
