import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { Product } from '../entities/product';
import { Operation } from '../entities/operation';
import { OperationsController } from './operations.controller';
import { OperationsService } from './operations.service';

@Module({
  imports: [SequelizeModule.forFeature([Product, Operation])],
  controllers: [OperationsController],
  providers: [OperationsService],
})
export class OperationsModule {}
