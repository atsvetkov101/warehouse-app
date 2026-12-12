import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Product } from '../entities/product';
import { Operation } from '../entities/operation';
import { OperationType } from './operation-type';
import { computeStockDelta } from './stock-delta';

export type StockDelta = {
  type: OperationType;
  quantity: number;
  productId: string;
  userId: string;
  idempotencyKey: string;
  recipientName?: string;
  comment?: string;
};

@Injectable()
export class OperationsService {
  private readonly logger = new Logger(OperationsService.name);

  constructor(
    @InjectModel(Product) private readonly productModel: typeof Product,
    @InjectModel(Operation) private readonly operationModel: typeof Operation,
  ) {}

  /**
   * Выполняет операцию (issue/return/restock) в одной транзакции.
   * @returns созданная или уже существующая операция + флаг wasExisting.
   */
  async execute(input: StockDelta): Promise<{ operation: Operation; wasExisting: boolean }> {
    const existing = await this.operationModel.findOne({
      where: { idempotencyKey: input.idempotencyKey },
    });
    if (existing) {
      this.logger.log(`Idempotent replay: key=${input.idempotencyKey} op=${existing.id}`);
      return { operation: existing, wasExisting: true };
    }

    const sequelize = this.operationModel.sequelize;
    if (!sequelize) {
      throw new Error('Sequelize instance not available for transaction');
    }

    const t = await sequelize.transaction();
    try {
      const product = await this.productModel.findOne({
        where: { id: input.productId },
        transaction: t,
        lock: t.LOCK.UPDATE,
      });

      if (!product) {
        throw new NotFoundException({ error: 'not_found', message: 'Товар не найден' });
      }
      if (!product.isActive) {
        throw new ConflictException({ error: 'product_inactive', message: 'Товар неактивен' });
      }

      const delta = computeStockDelta(input.type, input.quantity);
      if (product.stockCount + delta < 0) {
        throw new ConflictException({
          error: 'insufficient_stock',
          message: `Недостаточно товара: доступно ${product.stockCount}, запрошено ${input.quantity}`,
          details: { available: product.stockCount, requested: input.quantity },
        });
      }

      await product.update({ stockCount: product.stockCount + delta }, { transaction: t });

      const operation = await this.operationModel.create(
        {
          idempotencyKey: input.idempotencyKey,
          type: input.type,
          productId: input.productId,
          userId: input.userId,
          recipientName: input.recipientName ?? null,
          quantity: input.quantity,
          comment: input.comment ?? null,
        },
        { transaction: t },
      );

      await t.commit();
      return { operation, wasExisting: false };
    } catch (err) {
      await t.rollback();
      const e = err as { name?: string; code?: string };
      // UNIQUE-violation на idempotency_key (гонка двух одинаковых ключей) → вернуть существующую
      if (e.code === '23505') {
        const existingOp = await this.operationModel.findOne({
          where: { idempotencyKey: input.idempotencyKey },
        });
        if (existingOp) return { operation: existingOp, wasExisting: true };
      }
      throw err;
    }
  }

  /** Журнал операций по товару (пагинация). */
  async listByProduct(
    productId: string,
    page: number,
    pageSize: number,
    type?: OperationType,
  ): Promise<{ items: Operation[]; total: number }> {
    const where: Record<string, unknown> = { productId };
    if (type) where['type'] = type;
    const { rows, count } = await this.operationModel.findAndCountAll({
      where,
      order: [['createdAt', 'DESC']],
      limit: pageSize,
      offset: (page - 1) * pageSize,
    });
    return { items: rows, total: count };
  }

  /** Глобальный журнал всех операций. */
  async listAll(
    page: number,
    pageSize: number,
    filters: { type?: OperationType; productId?: string; userId?: string } = {},
  ): Promise<{ items: Operation[]; total: number }> {
    const where: Record<string, unknown> = {};
    if (filters.type) where['type'] = filters.type;
    if (filters.productId) where['productId'] = filters.productId;
    if (filters.userId) where['userId'] = filters.userId;
    const { rows, count } = await this.operationModel.findAndCountAll({
      where,
      order: [['createdAt', 'DESC']],
      limit: pageSize,
      offset: (page - 1) * pageSize,
      include: [{ model: Product, attributes: ['id', 'name'] }],
    });
    return { items: rows, total: count };
  }
}
