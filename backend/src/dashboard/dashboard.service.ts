import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, QueryTypes, WhereOptions, col, fn } from 'sequelize';
import { OperationDto, toOperationDto } from '../operations/operation.mapper';
import { OperationType } from '../operations/operation-type';
import { Operation } from '../entities/operation';
import { Product } from '../entities/product';
import { Stock } from '../entities/stock';
import { User } from '../entities/user';
import { Warehouse } from '../entities/warehouse';
import { ActivityQueryDto } from './dto/activity-query.dto';
import { SummaryQueryDto } from './dto/summary-query.dto';
import { TopIssuedQueryDto } from './dto/top-issued-query.dto';
import { DashboardPeriod, periodToFrom } from './period';

export type DashboardSummary = {
  totalProducts: number;
  activeProducts: number;
  totalWarehouses: number;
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
const WAREHOUSE_INCLUDE = {
  model: Warehouse,
  as: 'warehouse',
  attributes: ['id', 'name', 'code'],
};
const TARGET_WAREHOUSE_INCLUDE = {
  model: Warehouse,
  as: 'targetWarehouse',
  attributes: ['id', 'name', 'code'],
};

@Injectable()
export class DashboardService {
  constructor(
    @InjectModel(Product) private readonly productModel: typeof Product,
    @InjectModel(Operation) private readonly operationModel: typeof Operation,
    @InjectModel(Warehouse) private readonly warehouseModel: typeof Warehouse,
    @InjectModel(Stock) private readonly stockModel: typeof Stock,
  ) {}

  async summary(query: SummaryQueryDto = {}): Promise<DashboardSummary> {
    const { warehouseId } = query;
    const [
      totalProducts,
      activeProducts,
      totalWarehouses,
      totalStockUnits,
      outOfStock,
      typeRows,
      lastUpdatedAt,
    ] = await Promise.all([
      this.productModel.count(),
      this.productModel.count({ where: { isActive: true } }),
      this.warehouseModel.count({ where: { isActive: true } }),
      warehouseId
        ? this.stockModel.sum('quantity', { where: { warehouseId } })
        : this.stockModel.sum('quantity'),
      this.countOutOfStock(warehouseId),
      this.operationModel.findAll({
        attributes: ['type', [fn('COUNT', col('id')), 'count']],
        group: ['type'],
        raw: true,
      }),
      this.resolveLastUpdatedAt(),
    ]);

    const operationsByType: Record<OperationType, number> = {
      issue: 0,
      return: 0,
      restock: 0,
      transfer: 0,
    };
    for (const row of typeRows as unknown as Array<{ type: OperationType; count: string }>) {
      operationsByType[row.type] = Number(row.count);
    }

    return {
      totalProducts,
      activeProducts,
      totalWarehouses,
      totalStockUnits: totalStockUnits ?? 0,
      outOfStock,
      operationsByType,
      lastUpdatedAt,
    };
  }

  async topIssued(query: TopIssuedQueryDto): Promise<{ items: TopIssuedItem[] }> {
    const where = this.buildPeriodWhere(query.period, query.warehouseId);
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
      where: this.buildPeriodWhere(query.period, query.warehouseId),
      order: [['createdAt', 'DESC']],
      limit: query.limit,
      include: [PRODUCT_INCLUDE, USER_INCLUDE, WAREHOUSE_INCLUDE, TARGET_WAREHOUSE_INCLUDE],
    });
    return { items: rows.map((row) => toOperationDto(row)) };
  }

  private buildPeriodWhere(period: DashboardPeriod, warehouseId?: string): WhereOptions {
    const from = periodToFrom(period);
    if (from && warehouseId) {
      return { createdAt: { [Op.gte]: from }, warehouseId };
    }
    if (from) {
      return { createdAt: { [Op.gte]: from } };
    }
    if (warehouseId) {
      return { warehouseId };
    }
    return {};
  }

  /**
   * Число активных товаров без положительного остатка.
   * При заданном `warehouseId` — остаток считается только на этом складе,
   * иначе — по всем складам (как в v1 — только активные товары).
   */
  private async countOutOfStock(warehouseId?: string): Promise<number> {
    const sequelize = this.productModel.sequelize;
    if (!sequelize) {
      throw new Error('Sequelize instance not available');
    }
    const rows = await sequelize.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM "products" p
       WHERE p."is_active" = true
         AND NOT EXISTS (
           SELECT 1 FROM "stocks" s
           WHERE s."product_id" = p."id"
             AND s."quantity" > 0
             ${warehouseId ? 'AND s."warehouse_id" = :warehouseId' : ''}
         )`,
      { type: QueryTypes.SELECT, replacements: warehouseId ? { warehouseId } : {} },
    );
    return Number(rows[0]?.count ?? 0);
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
    const [lastProduct, lastOperation, lastStock] = await Promise.all([
      this.productModel.max('updatedAt'),
      this.operationModel.max('createdAt'),
      this.stockModel.max('updatedAt'),
    ]);
    const candidates = [
      this.toDate(lastProduct),
      this.toDate(lastOperation),
      this.toDate(lastStock),
    ].filter((value): value is Date => value !== null);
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
