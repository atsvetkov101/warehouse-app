import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { Operation } from '../entities/operation';
import { Product } from '../entities/product';
import { User } from '../entities/user';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

@Module({
  imports: [SequelizeModule.forFeature([Product, Operation, User])],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
