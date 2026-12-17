import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, Order, QueryTypes, WhereOptions, col, fn } from 'sequelize';
import { isUniqueConstraintError } from '../common/database/sequelize-errors';
import { Paged, buildMeta } from '../common/pagination/paged';
import { SortDir } from '../common/pagination/pagination-query.dto';
import { Category } from '../entities/category';
import { Operation } from '../entities/operation';
import { Product } from '../entities/product';
import { Stock } from '../entities/stock';
import { Warehouse } from '../entities/warehouse';
import { CreateProductDto } from './dto/create-product.dto';
import { ListProductsQueryDto } from './dto/list-products-query.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import {
  ProductCardDto,
  ProductListItemDto,
  ProductStockDto,
  ProductTotals,
  toProductCard,
  toProductListItem,
  toProductStock,
} from './product.mapper';

const SORTABLE: Record<string, string> = {
  name: 'name',
  sku: 'sku',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt',
};

const CATEGORY_INCLUDE = { model: Category, attributes: ['id', 'name'] };

@Injectable()
export class ProductsService {
  constructor(
    @InjectModel(Product) private readonly productModel: typeof Product,
    @InjectModel(Category) private readonly categoryModel: typeof Category,
    @InjectModel(Operation) private readonly operationModel: typeof Operation,
    @InjectModel(Stock) private readonly stockModel: typeof Stock,
    @InjectModel(Warehouse) private readonly warehouseModel: typeof Warehouse,
  ) {}

  async list(query: ListProductsQueryDto): Promise<Paged<ProductListItemDto>> {
    const where: WhereOptions = { isActive: query.isActive ?? true };
    if (query.name) {
      where['name'] = { [Op.iLike]: `%${query.name}%` };
    }
    if (query.sku) {
      where['sku'] = query.sku;
    }
    if (query.categoryId) {
      where['categoryId'] = query.categoryId;
    }
    if (query.inStock !== undefined) {
      const ids = await this.stockFilteredIds(query.inStock, query.warehouseId);
      where['id'] = { [Op.in]: ids };
    }

    const { rows, count } = await this.productModel.findAndCountAll({
      where,
      include: [CATEGORY_INCLUDE],
      order: this.buildOrder(query.sortBy, query.sortDir),
      limit: query.pageSize,
      offset: (query.page - 1) * query.pageSize,
    });

    const counts = await this.stockCounts(
      rows.map((row) => row.id),
      query.warehouseId,
    );
    return {
      items: rows.map((row) => toProductListItem(row, counts.get(row.id) ?? 0)),
      meta: buildMeta(query.page, query.pageSize, count),
    };
  }

  async get(id: string): Promise<ProductCardDto> {
    const product = await this.productModel.findByPk(id, { include: [CATEGORY_INCLUDE] });
    if (!product) {
      throw new NotFoundException({ error: 'not_found', message: 'Товар не найден' });
    }

    const stocks = await this.stockModel.findAll({
      where: { productId: id },
      include: [{ model: Warehouse, attributes: ['id', 'name', 'code'] }],
    });
    stocks.sort((a, b) => (a.warehouse?.name ?? '').localeCompare(b.warehouse?.name ?? '', 'ru'));

    const totalStock = stocks.reduce((sum, stock) => sum + stock.quantity, 0);
    const stockDtos: ProductStockDto[] = stocks.map((stock) => toProductStock(stock));
    const totals = await this.computeTotals(id);
    return toProductCard(product, totalStock, stockDtos, totals);
  }

  async create(dto: CreateProductDto): Promise<ProductCardDto> {
    await this.requireCategory(dto.categoryId);
    await this.requireWarehouse(dto.warehouseId);
    if (dto.sku) {
      await this.requireSkuFree(dto.sku);
    }

    const sequelize = this.productModel.sequelize;
    if (!sequelize) {
      throw new Error('Sequelize instance not available for transaction');
    }

    const transaction = await sequelize.transaction();
    try {
      const product = await this.productModel.create(
        {
          name: dto.name,
          sku: dto.sku ?? null,
          categoryId: dto.categoryId,
          unit: dto.unit,
          isActive: true,
        },
        { transaction },
      );
      await this.stockModel.create(
        {
          productId: product.id,
          warehouseId: dto.warehouseId,
          quantity: dto.initialStock,
          initialQuantity: dto.initialStock,
        },
        { transaction },
      );
      await transaction.commit();
      return await this.get(product.id);
    } catch (error) {
      await transaction.rollback();
      if (isUniqueConstraintError(error)) {
        throw this.skuTaken();
      }
      throw error;
    }
  }

  async update(id: string, dto: UpdateProductDto): Promise<ProductCardDto> {
    const product = await this.productModel.findByPk(id);
    if (!product) {
      throw new NotFoundException({ error: 'not_found', message: 'Товар не найден' });
    }
    if (dto.categoryId !== undefined) {
      await this.requireCategory(dto.categoryId);
    }
    if (dto.sku !== undefined && dto.sku) {
      await this.requireSkuFree(dto.sku, id);
    }

    const patch: Record<string, unknown> = {};
    if (dto.name !== undefined) patch['name'] = dto.name;
    if (dto.sku !== undefined) patch['sku'] = dto.sku;
    if (dto.categoryId !== undefined) patch['categoryId'] = dto.categoryId;
    if (dto.unit !== undefined) patch['unit'] = dto.unit;
    if (dto.isActive !== undefined) patch['isActive'] = dto.isActive;

    try {
      await product.update(patch);
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw this.skuTaken();
      }
      throw error;
    }
    return this.get(id);
  }

  async remove(id: string): Promise<{ id: string; isActive: boolean }> {
    const product = await this.productModel.findByPk(id);
    if (!product) {
      throw new NotFoundException({ error: 'not_found', message: 'Товар не найден' });
    }
    await product.update({ isActive: false });
    return { id: product.id, isActive: false };
  }

  private async requireCategory(categoryId: string): Promise<void> {
    const category = await this.categoryModel.findByPk(categoryId);
    if (!category) {
      throw new NotFoundException({ error: 'not_found', message: 'Категория не найдена' });
    }
  }

  private async requireWarehouse(warehouseId: string): Promise<void> {
    const warehouse = await this.warehouseModel.findByPk(warehouseId);
    if (!warehouse) {
      throw new NotFoundException({ error: 'not_found', message: 'Склад не найден' });
    }
  }

  private async requireSkuFree(sku: string, exceptId?: string): Promise<void> {
    const where: WhereOptions = { sku };
    if (exceptId) {
      where['id'] = { [Op.ne]: exceptId };
    }
    const existing = await this.productModel.findOne({ where });
    if (existing) {
      throw this.skuTaken();
    }
  }

  /** Множество товаров с остатком (или без) по складу либо суммарно (для фильтра inStock). */
  private async stockFilteredIds(inStock: boolean, warehouseId?: string): Promise<string[]> {
    const sequelize = this.productModel.sequelize;
    if (!sequelize) {
      throw new Error('Sequelize instance not available');
    }
    const replacements: Record<string, unknown> = {};
    let sql: string;
    if (inStock && warehouseId) {
      sql =
        'SELECT product_id AS id FROM stocks WHERE warehouse_id = :warehouseId AND quantity > 0';
      replacements['warehouseId'] = warehouseId;
    } else if (inStock) {
      sql = 'SELECT product_id AS id FROM stocks WHERE quantity > 0 GROUP BY product_id';
    } else if (warehouseId) {
      sql =
        'SELECT p.id AS id FROM products p WHERE NOT EXISTS (SELECT 1 FROM stocks s WHERE s.product_id = p.id AND s.warehouse_id = :warehouseId AND s.quantity > 0)';
      replacements['warehouseId'] = warehouseId;
    } else {
      sql =
        'SELECT p.id AS id FROM products p WHERE NOT EXISTS (SELECT 1 FROM stocks s WHERE s.product_id = p.id AND s.quantity > 0)';
    }
    const rows = await sequelize.query<{ id: string }>(sql, {
      replacements,
      type: QueryTypes.SELECT,
    });
    return rows.map((row) => row.id);
  }

  /** Остатки товаров по складу (или суммарно) для страницы списка. */
  private async stockCounts(ids: string[], warehouseId?: string): Promise<Map<string, number>> {
    const result = new Map<string, number>();
    if (ids.length === 0) {
      return result;
    }
    const sequelize = this.productModel.sequelize;
    if (!sequelize) {
      throw new Error('Sequelize instance not available');
    }
    const replacements: Record<string, unknown> = { ids };
    let sql: string;
    if (warehouseId) {
      sql =
        'SELECT product_id AS "productId", COALESCE(SUM(quantity), 0)::int AS qty FROM stocks WHERE product_id IN (:ids) AND warehouse_id = :warehouseId GROUP BY product_id';
      replacements['warehouseId'] = warehouseId;
    } else {
      sql =
        'SELECT product_id AS "productId", COALESCE(SUM(quantity), 0)::int AS qty FROM stocks WHERE product_id IN (:ids) GROUP BY product_id';
    }
    const rows = await sequelize.query<{ productId: string; qty: number }>(sql, {
      replacements,
      type: QueryTypes.SELECT,
    });
    for (const row of rows) {
      result.set(row.productId, Number(row.qty));
    }
    return result;
  }

  private async computeTotals(productId: string): Promise<ProductTotals> {
    const rows = await this.operationModel.findAll({
      attributes: ['type', [fn('SUM', col('quantity')), 'total']],
      where: { productId },
      group: ['type'],
      raw: true,
    });
    const totals: ProductTotals = {
      issued: 0,
      returned: 0,
      restocked: 0,
      transferredOut: 0,
      transferredIn: 0,
    };
    for (const row of rows as unknown as Array<{ type: string; total: string }>) {
      const value = Number(row.total);
      if (row.type === 'issue') totals.issued = value;
      else if (row.type === 'return') totals.returned = value;
      else if (row.type === 'restock') totals.restocked = value;
      else if (row.type === 'transfer') {
        // Перемещение — и исходящее (источник), и входящее (получатель) для товара.
        totals.transferredOut = value;
        totals.transferredIn = value;
      }
    }
    return totals;
  }

  private buildOrder(sortBy: string | undefined, sortDir: SortDir): Order {
    const column = (sortBy && SORTABLE[sortBy]) || 'createdAt';
    return [[column, sortDir === 'asc' ? 'ASC' : 'DESC']];
  }

  private skuTaken(): ConflictException {
    return new ConflictException({ error: 'sku_taken', message: 'Артикул уже занят' });
  }
}
