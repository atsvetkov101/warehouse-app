import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { Operation } from '../entities/operation';
import { Product } from '../entities/product';
import { Stock } from '../entities/stock';
import { User } from '../entities/user';
import { Warehouse } from '../entities/warehouse';
import { OperationsController } from './operations.controller';
import { OperationsService } from './operations.service';
import { ProductOperationsController } from './product-operations.controller';

@Module({
  imports: [SequelizeModule.forFeature([Product, Operation, User, Warehouse, Stock])],
  controllers: [OperationsController, ProductOperationsController],
  providers: [OperationsService],
})
export class OperationsModule {}
