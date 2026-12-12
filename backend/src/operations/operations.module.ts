import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { Operation } from '../entities/operation';
import { Product } from '../entities/product';
import { User } from '../entities/user';
import { OperationsController } from './operations.controller';
import { OperationsService } from './operations.service';
import { ProductOperationsController } from './product-operations.controller';

@Module({
  imports: [SequelizeModule.forFeature([Product, Operation, User])],
  controllers: [OperationsController, ProductOperationsController],
  providers: [OperationsService],
})
export class OperationsModule {}
