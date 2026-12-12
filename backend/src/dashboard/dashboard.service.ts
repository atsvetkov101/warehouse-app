import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Product } from '../entities/product';
import { Operation } from '../entities/operation';

@Injectable()
export class DashboardService {
  constructor(
    @InjectModel(Product) private readonly productModel: typeof Product,
    @InjectModel(Operation) private readonly operationModel: typeof Operation,
  ) {}

  async summary() {
    const [totalProducts, activeProducts, outOfStock, totalStockUnits] = await Promise.all([
      this.productModel.count(),
      this.productModel.count({ where: { isActive: true } }),
      this.productModel.count({ where: { stockCount: 0, isActive: true } }),
      this.productModel.sum('stockCount'),
    ]);
    return {
      totalProducts,
      activeProducts,
      totalStockUnits: totalStockUnits ?? 0,
      outOfStock,
      operationsByType: { issue: 0, return: 0, restock: 0 },
      lastUpdatedAt: new Date().toISOString(),
    };
  }

  async topIssued(period: string, limit: number) {
    return { items: [], period, limit };
  }

  async activity(period: string, limit: number) {
    return { items: [], period, limit };
  }
}
