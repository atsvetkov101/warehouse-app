import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, Order, WhereOptions, col, fn } from 'sequelize';
import { isUniqueConstraintError } from '../common/database/sequelize-errors';
import { Paged, buildMeta } from '../common/pagination/paged';
import { SortDir } from '../common/pagination/pagination-query.dto';
import { Category } from '../entities/category';
import { Operation } from '../entities/operation';
import { Product } from '../entities/product';
import { CreateProductDto } from './dto/create-product.dto';
import { ListProductsQueryDto } from './dto/list-products-query.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import {
  ProductCardDto,
  ProductListItemDto,
  ProductTotals,
  toProductCard,
  toProductListItem,
} from './product.mapper';

const SORTABLE: Record<string, string> = {
  name: 'name',
  sku: 'sku',
  stockCount: 'stockCount',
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
      where['stockCount'] = query.inStock ? { [Op.gt]: 0 } : { [Op.eq]: 0 };
    }

    const { rows, count } = await this.productModel.findAndCountAll({
      where,
      attributes: { exclude: ['initialStock'] },
      include: [CATEGORY_INCLUDE],
      order: this.buildOrder(query.sortBy, query.sortDir),
      limit: query.pageSize,
      offset: (query.page - 1) * query.pageSize,
    });

    return {
      items: rows.map((row) => toProductListItem(row)),
      meta: buildMeta(query.page, query.pageSize, count),
    };
  }

  async get(id: string): Promise<ProductCardDto> {
    const product = await this.productModel.findByPk(id, { include: [CATEGORY_INCLUDE] });
    if (!product) {
      throw new NotFoundException({ error: 'not_found', message: 'Товар не найден' });
    }
    const totals = await this.computeTotals(id);
    return toProductCard(product, totals);
  }

  async create(dto: CreateProductDto): Promise<ProductListItemDto> {
    await this.requireCategory(dto.categoryId);
    if (dto.sku) {
      await this.requireSkuFree(dto.sku);
    }
    try {
      const product = await this.productModel.create({
        name: dto.name,
        sku: dto.sku ?? null,
        categoryId: dto.categoryId,
        unit: dto.unit,
        stockCount: dto.initialStock,
        initialStock: dto.initialStock,
        isActive: true,
      });
      const created = await this.loadWithCategory(product.id);
      return toProductListItem(created);
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw this.skuTaken();
      }
      throw error;
    }
  }

  async update(id: string, dto: UpdateProductDto): Promise<ProductListItemDto> {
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
    const updated = await this.loadWithCategory(id);
    return toProductListItem(updated);
  }

  async remove(id: string): Promise<{ id: string; isActive: boolean }> {
    const product = await this.productModel.findByPk(id);
    if (!product) {
      throw new NotFoundException({ error: 'not_found', message: 'Товар не найден' });
    }
    await product.update({ isActive: false });
    return { id: product.id, isActive: false };
  }

  private async loadWithCategory(id: string): Promise<Product> {
    const product = await this.productModel.findByPk(id, { include: [CATEGORY_INCLUDE] });
    if (!product) {
      throw new NotFoundException({ error: 'not_found', message: 'Товар не найден' });
    }
    return product;
  }

  private async requireCategory(categoryId: string): Promise<void> {
    const category = await this.categoryModel.findByPk(categoryId);
    if (!category) {
      throw new NotFoundException({ error: 'not_found', message: 'Категория не найдена' });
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

  private async computeTotals(productId: string): Promise<ProductTotals> {
    const rows = await this.operationModel.findAll({
      attributes: ['type', [fn('SUM', col('quantity')), 'total']],
      where: { productId },
      group: ['type'],
      raw: true,
    });
    const totals: ProductTotals = { issued: 0, returned: 0, restocked: 0 };
    for (const row of rows as unknown as Array<{ type: string; total: string }>) {
      const value = Number(row.total);
      if (row.type === 'issue') totals.issued = value;
      if (row.type === 'return') totals.returned = value;
      if (row.type === 'restock') totals.restocked = value;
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
