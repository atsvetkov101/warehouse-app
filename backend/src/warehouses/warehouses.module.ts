import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { Category } from '../entities/category';
import { Product } from '../entities/product';
import { Stock } from '../entities/stock';
import { Warehouse } from '../entities/warehouse';
import { WarehousesController } from './warehouses.controller';
import { WarehousesService } from './warehouses.service';

@Module({
  imports: [SequelizeModule.forFeature([Warehouse, Stock, Product, Category])],
  controllers: [WarehousesController],
  providers: [WarehousesService],
})
export class WarehousesModule {}
