import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { Product } from '../entities/product';
import { Operation } from '../entities/operation';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

@Module({
  imports: [SequelizeModule.forFeature([Product, Operation])],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
