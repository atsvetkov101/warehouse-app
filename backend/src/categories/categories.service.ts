import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, Order, WhereOptions, fn, col } from 'sequelize';
import { buildMeta, Paged } from '../common/pagination/paged';
import { SortDir } from '../common/pagination/pagination-query.dto';
import { isUniqueConstraintError } from '../common/database/sequelize-errors';
import { Category } from '../entities/category';
import { Product } from '../entities/product';
import { CategoryDto, toCategoryDto } from './category.mapper';
import { CreateCategoryDto } from './dto/create-category.dto';
import { ListCategoriesQueryDto } from './dto/list-categories-query.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

const SORTABLE: Record<string, string> = {
  name: 'name',
  createdAt: 'createdAt',
};

@Injectable()
export class CategoriesService {
  constructor(
    @InjectModel(Category) private readonly categoryModel: typeof Category,
    @InjectModel(Product) private readonly productModel: typeof Product,
  ) {}

  async list(query: ListCategoriesQueryDto): Promise<Paged<CategoryDto>> {
    const where: WhereOptions = {};
    if (query.name) {
      where['name'] = { [Op.iLike]: `%${query.name}%` };
    }

    const { rows, count } = await this.categoryModel.findAndCountAll({
      where,
      order: this.buildOrder(query.sortBy, query.sortDir),
      limit: query.pageSize,
      offset: (query.page - 1) * query.pageSize,
    });

    const counts = await this.countProducts(rows.map((row) => row.id));
    return {
      items: rows.map((row) => toCategoryDto(row, counts.get(row.id) ?? 0)),
      meta: buildMeta(query.page, query.pageSize, count),
    };
  }

  async create(dto: CreateCategoryDto): Promise<CategoryDto> {
    const existing = await this.categoryModel.findOne({ where: { name: dto.name } });
    if (existing) {
      throw this.taken();
    }
    try {
      const category = await this.categoryModel.create({
        name: dto.name,
        description: dto.description ?? null,
      });
      return toCategoryDto(category, 0);
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw this.taken();
      }
      throw error;
    }
  }

  async update(id: string, dto: UpdateCategoryDto): Promise<CategoryDto> {
    const category = await this.categoryModel.findByPk(id);
    if (!category) {
      throw new NotFoundException({ error: 'not_found', message: 'Категория не найдена' });
    }
    const duplicate = await this.categoryModel.findOne({
      where: { name: dto.name, id: { [Op.ne]: id } },
    });
    if (duplicate) {
      throw this.taken();
    }
    try {
      await category.update({ name: dto.name, description: dto.description ?? null });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw this.taken();
      }
      throw error;
    }
    const count = await this.productModel.count({ where: { categoryId: id } });
    return toCategoryDto(category, count);
  }

  async remove(id: string): Promise<void> {
    const category = await this.categoryModel.findByPk(id);
    if (!category) {
      throw new NotFoundException({ error: 'not_found', message: 'Категория не найдена' });
    }
    const count = await this.productModel.count({ where: { categoryId: id } });
    if (count > 0) {
      throw new ConflictException({
        error: 'category_in_use',
        message: 'Нельзя удалить категорию: есть товары',
        details: { productCount: count },
      });
    }
    await category.destroy();
  }

  private buildOrder(sortBy: string | undefined, sortDir: SortDir): Order {
    const column = (sortBy && SORTABLE[sortBy]) || 'createdAt';
    return [[column, sortDir === 'asc' ? 'ASC' : 'DESC']];
  }

  private async countProducts(ids: string[]): Promise<Map<string, number>> {
    if (ids.length === 0) {
      return new Map();
    }
    const rows = await this.productModel.findAll({
      attributes: ['categoryId', [fn('COUNT', col('id')), 'count']],
      where: { categoryId: { [Op.in]: ids } },
      group: ['categoryId'],
      raw: true,
    });
    const result = new Map<string, number>();
    for (const row of rows as unknown as Array<{ categoryId: string; count: string }>) {
      result.set(row.categoryId, Number(row.count));
    }
    return result;
  }

  private taken(): ConflictException {
    return new ConflictException({
      error: 'category_taken',
      message: 'Категория с таким названием уже существует',
    });
  }
}
