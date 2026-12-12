import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op } from 'sequelize';
import { Category } from '../entities/category';
import { Product } from '../entities/product';

@Injectable()
export class CategoriesService {
  constructor(
    @InjectModel(Category) private readonly categoryModel: typeof Category,
    @InjectModel(Product) private readonly productModel: typeof Product,
  ) {}

  async list(page: number, pageSize: number) {
    const { rows, count } = await this.categoryModel.findAndCountAll({
      order: [['createdAt', 'DESC']],
      limit: pageSize,
      offset: (page - 1) * pageSize,
    });
    return {
      items: rows,
      meta: { page, pageSize, total: count, totalPages: Math.ceil(count / pageSize) },
    };
  }

  async create(body: { name: string; description?: string }) {
    const existing = await this.categoryModel.findOne({ where: { name: body.name } });
    if (existing)
      throw new ConflictException({ error: 'category_taken', message: 'Категория уже существует' });
    return this.categoryModel.create({ name: body.name, description: body.description });
  }

  async update(id: string, body: { name: string; description?: string }) {
    const category = await this.categoryModel.findByPk(id);
    if (!category)
      throw new NotFoundException({ error: 'not_found', message: 'Категория не найдена' });
    const existing = await this.categoryModel.findOne({
      where: { name: body.name, id: { [Op.ne]: id } },
    });
    if (existing)
      throw new ConflictException({ error: 'category_taken', message: 'Категория уже существует' });
    return category.update({ name: body.name, description: body.description });
  }

  async remove(id: string) {
    const category = await this.categoryModel.findByPk(id);
    if (!category)
      throw new NotFoundException({ error: 'not_found', message: 'Категория не найдена' });
    const count = await this.productModel.count({ where: { categoryId: id } });
    if (count > 0)
      throw new ConflictException({
        error: 'category_in_use',
        message: 'Категория содержит товары',
      });
    await category.destroy();
    return { id, deleted: true };
  }
}
