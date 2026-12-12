import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op } from 'sequelize';
import { Category } from '../entities/category';
import { Product } from '../entities/product';

@Injectable()
export class ProductsService {
  constructor(@InjectModel(Product) private readonly productModel: typeof Product) {}

  async list(params: {
    page: number;
    pageSize: number;
    name?: string;
    sku?: string;
    categoryId?: string;
    inStock?: boolean;
    isActive?: boolean;
  }) {
    const whereClause: Record<string, unknown> = {};
    if (params.name) whereClause['name'] = { [Op.iLike]: `%${params.name}%` };
    if (params.sku) whereClause['sku'] = params.sku;
    if (params.categoryId) whereClause['categoryId'] = params.categoryId;
    if (params.inStock !== undefined) {
      whereClause['stockCount'] = params.inStock ? { [Op.gt]: 0 } : { [Op.eq]: 0 };
    }
    if (params.isActive !== undefined) whereClause['isActive'] = params.isActive;

    const { rows, count } = await this.productModel.findAndCountAll({
      where: whereClause,
      include: [{ model: Category, attributes: ['id', 'name'] }],
      order: [['createdAt', 'DESC']],
      limit: params.pageSize,
      offset: (params.page - 1) * params.pageSize,
    });
    return {
      items: rows,
      meta: {
        page: params.page,
        pageSize: params.pageSize,
        total: count,
        totalPages: Math.ceil(count / params.pageSize),
      },
    };
  }

  async get(id: string) {
    const product = await this.productModel.findByPk(id, {
      include: [{ model: Category, attributes: ['id', 'name'] }],
    });
    if (!product) throw new NotFoundException({ error: 'not_found', message: 'Товар не найден' });
    return product;
  }

  async create(body: {
    name: string;
    sku?: string;
    categoryId: string;
    unit: string;
    initialStock: number;
  }) {
    if (body.sku) {
      const existing = await this.productModel.findOne({ where: { sku: body.sku } });
      if (existing)
        throw new ConflictException({ error: 'sku_taken', message: 'Артикул уже занят' });
    }
    return this.productModel.create({
      name: body.name,
      sku: body.sku ?? null,
      categoryId: body.categoryId,
      unit: body.unit,
      stockCount: body.initialStock,
      initialStock: body.initialStock,
    });
  }

  async update(
    id: string,
    body: { name?: string; sku?: string; categoryId?: string; unit?: string; isActive?: boolean },
  ) {
    const product = await this.productModel.findByPk(id);
    if (!product) throw new NotFoundException({ error: 'not_found', message: 'Товар не найден' });
    if (body.sku) {
      const existing = await this.productModel.findOne({
        where: { sku: body.sku, id: { [Op.ne]: id } },
      });
      if (existing)
        throw new ConflictException({ error: 'sku_taken', message: 'Артикул уже занят' });
    }
    const patch: Record<string, unknown> = {};
    if (body.name !== undefined) patch['name'] = body.name;
    if (body.sku !== undefined) patch['sku'] = body.sku;
    if (body.categoryId !== undefined) patch['categoryId'] = body.categoryId;
    if (body.unit !== undefined) patch['unit'] = body.unit;
    if (body.isActive !== undefined) patch['isActive'] = body.isActive;
    return product.update(patch);
  }

  async remove(id: string) {
    const product = await this.productModel.findByPk(id);
    if (!product) throw new NotFoundException({ error: 'not_found', message: 'Товар не найден' });
    await product.update({ isActive: false });
    return { id: product.id, isActive: false };
  }
}
