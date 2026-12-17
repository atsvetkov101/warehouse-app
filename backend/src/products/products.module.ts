import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { Category } from '../entities/category';
import { Operation } from '../entities/operation';
import { Product } from '../entities/product';
import { Stock } from '../entities/stock';
import { Warehouse } from '../entities/warehouse';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';

@Module({
  imports: [SequelizeModule.forFeature([Product, Category, Operation, Stock, Warehouse])],
  controllers: [ProductsController],
  providers: [ProductsService],
})
export class ProductsModule {}
