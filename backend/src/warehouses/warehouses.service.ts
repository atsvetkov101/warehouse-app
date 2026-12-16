import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, Order, WhereOptions, col, fn } from 'sequelize';
import { isUniqueConstraintError } from '../common/database/sequelize-errors';
import { Paged, buildMeta } from '../common/pagination/paged';
import { SortDir } from '../common/pagination/pagination-query.dto';
import { Category } from '../entities/category';
import { Product } from '../entities/product';
import { Stock } from '../entities/stock';
import { Warehouse } from '../entities/warehouse';
import { CreateWarehouseDto } from './dto/create-warehouse.dto';
import { ListStocksQueryDto } from './dto/list-stocks-query.dto';
import { ListWarehousesQueryDto } from './dto/list-warehouses-query.dto';
import { UpdateWarehouseDto } from './dto/update-warehouse.dto';
import {
  WarehouseDto,
  WarehouseStockItemDto,
  toWarehouseDto,
  toWarehouseStockItem,
} from './warehouse.mapper';

const SORTABLE: Record<string, string> = {
  name: 'name',
  code: 'code',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt',
};

@Injectable()
export class WarehousesService {
  constructor(
    @InjectModel(Warehouse) private readonly warehouseModel: typeof Warehouse,
    @InjectModel(Stock) private readonly stockModel: typeof Stock,
  ) {}

  async list(query: ListWarehousesQueryDto): Promise<Paged<WarehouseDto>> {
    const where: WhereOptions = { isActive: query.isActive ?? true };
    if (query.name) {
      where['name'] = { [Op.iLike]: `%${query.name}%` };
    }

    const { rows, count } = await this.warehouseModel.findAndCountAll({
      where,
      order: this.buildOrder(query.sortBy, query.sortDir),
      limit: query.pageSize,
      offset: (query.page - 1) * query.pageSize,
    });

    const aggregates = await this.stockAggregates(rows.map((row) => row.id));
    return {
      items: rows.map((row) =>
        toWarehouseDto(row, aggregates.get(row.id) ?? { totalStockUnits: 0, productCount: 0 }),
      ),
      meta: buildMeta(query.page, query.pageSize, count),
    };
  }

  async create(dto: CreateWarehouseDto): Promise<WarehouseDto> {
    await this.requireNameCodeFree(dto.name, dto.code);
    try {
      const warehouse = await this.warehouseModel.create({
        name: dto.name,
        code: dto.code,
        address: dto.address ?? null,
        isActive: true,
      });
      return toWarehouseDto(warehouse, { totalStockUnits: 0, productCount: 0 });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw this.taken();
      }
      throw error;
    }
  }

  async update(id: string, dto: UpdateWarehouseDto): Promise<WarehouseDto> {
    const warehouse = await this.warehouseModel.findByPk(id);
    if (!warehouse) {
      throw new NotFoundException({ error: 'not_found', message: 'Склад не найден' });
    }
    await this.requireNameCodeFree(dto.name, dto.code, id);

    const patch: Record<string, unknown> = {};
    if (dto.name !== undefined) patch['name'] = dto.name;
    if (dto.code !== undefined) patch['code'] = dto.code;
    if (dto.address !== undefined) patch['address'] = dto.address;

    try {
      await warehouse.update(patch);
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw this.taken();
      }
      throw error;
    }

    const aggregates = await this.stockAggregates([id]);
    return toWarehouseDto(warehouse, aggregates.get(id) ?? { totalStockUnits: 0, productCount: 0 });
  }

  async remove(id: string): Promise<{ id: string; isActive: boolean }> {
    const warehouse = await this.warehouseModel.findByPk(id);
    if (!warehouse) {
      throw new NotFoundException({ error: 'not_found', message: 'Склад не найден' });
    }

    const total = await this.stockModel.sum('quantity', { where: { warehouseId: id } });
    if ((total ?? 0) > 0) {
      throw new ConflictException({
        error: 'warehouse_not_empty',
        message: 'Нельзя деактивировать склад с ненулевым остатком',
        details: { totalStockUnits: total ?? 0 },
      });
    }

    await warehouse.update({ isActive: false });
    return { id: warehouse.id, isActive: false };
  }

  async listStocks(
    warehouseId: string,
    query: ListStocksQueryDto,
  ): Promise<Paged<WarehouseStockItemDto>> {
    const warehouse = await this.warehouseModel.findByPk(warehouseId);
    if (!warehouse) {
      throw new NotFoundException({ error: 'not_found', message: 'Склад не найден' });
    }

    const productWhere: WhereOptions = {};
    if (query.name) {
      productWhere['name'] = { [Op.iLike]: `%${query.name}%` };
    }
    if (query.categoryId) {
      productWhere['categoryId'] = query.categoryId;
    }

    const stockWhere: WhereOptions = { warehouseId };
    if (query.inStock === true) {
      stockWhere['quantity'] = { [Op.gt]: 0 };
    } else if (query.inStock === false) {
      stockWhere['quantity'] = { [Op.eq]: 0 };
    }

    const { rows, count } = await this.stockModel.findAndCountAll({
      where: stockWhere,
      include: [
        {
          model: Product,
          where: productWhere,
          required: true,
          include: [{ model: Category }],
        },
      ],
      order: this.buildStockOrder(query.sortBy, query.sortDir),
      limit: query.pageSize,
      offset: (query.page - 1) * query.pageSize,
    });

    return {
      items: rows.map((row) => toWarehouseStockItem(row)),
      meta: buildMeta(query.page, query.pageSize, count),
    };
  }

  private async stockAggregates(
    ids: string[],
  ): Promise<Map<string, { totalStockUnits: number; productCount: number }>> {
    const result = new Map<string, { totalStockUnits: number; productCount: number }>();
    if (ids.length === 0) {
      return result;
    }
    const rows = await this.stockModel.findAll({
      attributes: [
        'warehouseId',
        [fn('SUM', col('quantity')), 'total'],
        [fn('COUNT', col('id')), 'count'],
      ],
      where: { warehouseId: { [Op.in]: ids }, quantity: { [Op.gt]: 0 } },
      group: ['warehouseId'],
      raw: true,
    });
    for (const row of rows as unknown as Array<{
      warehouseId: string;
      total: string;
      count: string;
    }>) {
      result.set(row.warehouseId, {
        totalStockUnits: Number(row.total),
        productCount: Number(row.count),
      });
    }
    return result;
  }

  private buildOrder(sortBy: string | undefined, sortDir: SortDir): Order {
    const column = (sortBy && SORTABLE[sortBy]) || 'name';
    return [[column, sortDir === 'asc' ? 'ASC' : 'DESC']];
  }

  private buildStockOrder(sortBy: string | undefined, sortDir: SortDir): Order {
    const dir = sortDir === 'asc' ? 'ASC' : 'DESC';
    if (sortBy === 'quantity') {
      return [['quantity', dir]];
    }
    return [[{ model: Product, as: 'product' }, 'name', dir]];
  }

  private async requireNameCodeFree(
    name: string | undefined,
    code: string | undefined,
    exceptId?: string,
  ): Promise<void> {
    const or: WhereOptions[] = [];
    if (name !== undefined) or.push({ name });
    if (code !== undefined) or.push({ code });
    if (or.length === 0) {
      return;
    }
    // Ветвим построение условия, а не мутируем объект: WhereOptions — union,
    // точечная запись по строковому ключу в него не типизируется.
    const where: WhereOptions = exceptId
      ? { [Op.and]: [{ [Op.or]: or }, { id: { [Op.ne]: exceptId } }] }
      : { [Op.or]: or };
    const existing = await this.warehouseModel.findOne({ where });
    if (existing) {
      throw this.taken();
    }
  }

  private taken(): ConflictException {
    return new ConflictException({
      error: 'warehouse_taken',
      message: 'Склад с таким названием или кодом уже существует',
    });
  }
}
