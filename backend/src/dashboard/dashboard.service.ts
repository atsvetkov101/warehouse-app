import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, WhereOptions, col, fn } from 'sequelize';
import { OperationDto, toOperationDto } from '../operations/operation.mapper';
import { OperationType } from '../operations/operation-type';
import { Operation } from '../entities/operation';
import { Product } from '../entities/product';
import { User } from '../entities/user';
import { ActivityQueryDto } from './dto/activity-query.dto';
import { TopIssuedQueryDto } from './dto/top-issued-query.dto';
import { DashboardPeriod, periodToFrom } from './period';

export type DashboardSummary = {
  totalProducts: number;
  activeProducts: number;
  totalStockUnits: number;
  outOfStock: number;
  operationsByType: Record<OperationType, number>;
  lastUpdatedAt: string;
};

export type TopIssuedItem = {
  productId: string;
  name: string;
  issuedTotal: number;
  returnTotal: number;
};

const PRODUCT_INCLUDE = { model: Product, attributes: ['id', 'name'] };
const USER_INCLUDE = { model: User, attributes: ['id', 'displayName'] };

@Injectable()
export class DashboardService {
  constructor(
    @InjectModel(Product) private readonly productModel: typeof Product,
    @InjectModel(Operation) private readonly operationModel: typeof Operation,
  ) {}

  async summary(): Promise<DashboardSummary> {
    const [totalProducts, activeProducts, outOfStock, totalStockUnits, typeRows, lastUpdatedAt] =
      await Promise.all([
        this.productModel.count(),
        this.productModel.count({ where: { isActive: true } }),
        this.productModel.count({ where: { stockCount: 0, isActive: true } }),
        this.productModel.sum('stockCount'),
        this.operationModel.findAll({
          attributes: ['type', [fn('COUNT', col('id')), 'count']],
          group: ['type'],
          raw: true,
        }),
        this.resolveLastUpdatedAt(),
      ]);

    const operationsByType: Record<OperationType, number> = { issue: 0, return: 0, restock: 0 };
    for (const row of typeRows as unknown as Array<{ type: OperationType; count: string }>) {
      operationsByType[row.type] = Number(row.count);
    }

    return {
      totalProducts,
      activeProducts,
      totalStockUnits: totalStockUnits ?? 0,
      outOfStock,
      operationsByType,
      lastUpdatedAt,
    };
  }

  async topIssued(query: TopIssuedQueryDto): Promise<{ items: TopIssuedItem[] }> {
    const where = this.periodWhere(query.period);
    const rows = await this.operationModel.findAll({
      attributes: ['productId', 'type', [fn('SUM', col('quantity')), 'total']],
      where,
      group: ['productId', 'type'],
      raw: true,
    });

    const aggregated = new Map<string, { issued: number; returned: number }>();
    for (const row of rows as unknown as Array<{
      productId: string;
      type: string;
      total: string;
    }>) {
      const entry = aggregated.get(row.productId) ?? { issued: 0, returned: 0 };
      const value = Number(row.total);
      if (row.type === OperationType.Issue) entry.issued = value;
      if (row.type === OperationType.Return) entry.returned = value;
      aggregated.set(row.productId, entry);
    }

    const ranked = [...aggregated.entries()]
      .filter(([, value]) => value.issued > 0)
      .sort((a, b) => b[1].issued - a[1].issued)
      .slice(0, query.limit);

    const names = await this.productNames(ranked.map(([productId]) => productId));
    const items: TopIssuedItem[] = ranked.map(([productId, value]) => ({
      productId,
      name: names.get(productId) ?? '',
      issuedTotal: value.issued,
      returnTotal: value.returned,
    }));

    return { items };
  }

  async activity(query: ActivityQueryDto): Promise<{ items: OperationDto[] }> {
    const rows = await this.operationModel.findAll({
      where: this.periodWhere(query.period),
      order: [['createdAt', 'DESC']],
      limit: query.limit,
      include: [PRODUCT_INCLUDE, USER_INCLUDE],
    });
    return { items: rows.map((row) => toOperationDto(row)) };
  }

  private periodWhere(period: DashboardPeriod): WhereOptions {
    const from = periodToFrom(period);
    const where: WhereOptions = {};
    if (from) {
      where['createdAt'] = { [Op.gte]: from };
    }
    return where;
  }

  private async productNames(ids: string[]): Promise<Map<string, string>> {
    if (ids.length === 0) {
      return new Map();
    }
    const rows = await this.productModel.findAll({
      attributes: ['id', 'name'],
      where: { id: ids },
      raw: true,
    });
    const result = new Map<string, string>();
    for (const row of rows as unknown as Array<{ id: string; name: string }>) {
      result.set(row.id, row.name);
    }
    return result;
  }

  private async resolveLastUpdatedAt(): Promise<string> {
    const [lastProduct, lastOperation] = await Promise.all([
      this.productModel.max('updatedAt'),
      this.operationModel.max('createdAt'),
    ]);
    const candidates = [this.toDate(lastProduct), this.toDate(lastOperation)].filter(
      (value): value is Date => value !== null,
    );
    if (candidates.length === 0) {
      return new Date().toISOString();
    }
    const latest = candidates.reduce((a, b) => (a.getTime() >= b.getTime() ? a : b));
    return latest.toISOString();
  }

  private toDate(value: unknown): Date | null {
    if (value instanceof Date) {
      return value;
    }
    if (typeof value === 'string') {
      const parsed = new Date(value);
      return Number.isNaN(parsed.getTime()) ? null : parsed;
    }
    return null;
  }
}
