import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, Order, WhereOptions } from 'sequelize';
import { Paged, buildMeta } from '../common/pagination/paged';
import { Product } from '../entities/product';
import { User } from '../entities/user';
import { Operation } from '../entities/operation';
import { OperationDto, toOperationDto } from './operation.mapper';
import { OperationType } from './operation-type';
import { computeStockDelta } from './stock-delta';
import { ListOperationsQueryDto } from './dto/list-operations-query.dto';
import { ListProductOperationsQueryDto } from './dto/list-product-operations-query.dto';

export type OperationInput = {
  type: OperationType;
  productId: string;
  quantity: number;
  userId: string;
  idempotencyKey: string;
  recipientName?: string;
  comment?: string;
};

export type ExecuteResult = {
  operation: OperationDto;
  wasExisting: boolean;
};

const PRODUCT_INCLUDE = { model: Product, attributes: ['id', 'name'] };
const USER_INCLUDE = { model: User, attributes: ['id', 'displayName'] };

@Injectable()
export class OperationsService {
  private readonly logger = new Logger(OperationsService.name);

  constructor(
    @InjectModel(Product) private readonly productModel: typeof Product,
    @InjectModel(Operation) private readonly operationModel: typeof Operation,
  ) {}

  /** Выполняет операцию (issue/return/restock) в одной транзакции. */
  async execute(input: OperationInput): Promise<ExecuteResult> {
    this.validateRecipient(input);

    const existing = await this.operationModel.findOne({
      where: { idempotencyKey: input.idempotencyKey },
    });
    if (existing) {
      this.logger.log(`Idempotent replay: key=${input.idempotencyKey} op=${existing.id}`);
      return {
        operation: toOperationDto(await this.loadOperation(existing.id)),
        wasExisting: true,
      };
    }

    const sequelize = this.operationModel.sequelize;
    if (!sequelize) {
      throw new Error('Sequelize instance not available for transaction');
    }

    const transaction = await sequelize.transaction();
    try {
      const product = await this.productModel.findOne({
        where: { id: input.productId },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (!product) {
        throw new NotFoundException({ error: 'not_found', message: 'Товар не найден' });
      }
      if (!product.isActive) {
        throw new ConflictException({ error: 'product_inactive', message: 'Товар неактивен' });
      }

      const delta = computeStockDelta(input.type, input.quantity);
      if (input.type === OperationType.Issue && product.stockCount < input.quantity) {
        throw new ConflictException({
          error: 'insufficient_stock',
          message: `Недостаточно товара: доступно ${product.stockCount}, запрошено ${input.quantity}`,
          details: { available: product.stockCount, requested: input.quantity },
        });
      }

      await product.update({ stockCount: product.stockCount + delta }, { transaction });

      const created = await this.operationModel.create(
        {
          idempotencyKey: input.idempotencyKey,
          type: input.type,
          productId: input.productId,
          userId: input.userId,
          recipientName: input.recipientName ?? null,
          quantity: input.quantity,
          comment: input.comment ?? null,
        },
        { transaction },
      );

      await transaction.commit();
      return {
        operation: toOperationDto(await this.loadOperation(created.id)),
        wasExisting: false,
      };
    } catch (error) {
      await transaction.rollback();
      if (this.isUniqueViolation(error)) {
        const existingOp = await this.operationModel.findOne({
          where: { idempotencyKey: input.idempotencyKey },
        });
        if (existingOp) {
          return {
            operation: toOperationDto(await this.loadOperation(existingOp.id)),
            wasExisting: true,
          };
        }
      }
      throw error;
    }
  }

  /** Журнал операций по товару (пагинация, новые сверху). */
  async listByProduct(
    productId: string,
    query: ListProductOperationsQueryDto,
  ): Promise<Paged<OperationDto>> {
    const product = await this.productModel.findByPk(productId);
    if (!product) {
      throw new NotFoundException({ error: 'not_found', message: 'Товар не найден' });
    }
    return this.paginate(query, { productId, ...(query.type ? { type: query.type } : {}) });
  }

  /** Глобальный журнал всех операций. */
  async listAll(query: ListOperationsQueryDto): Promise<Paged<OperationDto>> {
    const where: WhereOptions = {};
    if (query.type) where['type'] = query.type;
    if (query.productId) where['productId'] = query.productId;
    if (query.userId) where['userId'] = query.userId;
    if (query.from || query.to) {
      const range: Record<symbol, Date> = {};
      if (query.from) range[Op.gte] = new Date(query.from);
      if (query.to) range[Op.lte] = new Date(query.to);
      where['createdAt'] = range;
    }
    return this.paginate(query, where);
  }

  private async paginate(
    query: { page: number; pageSize: number },
    where: WhereOptions,
  ): Promise<Paged<OperationDto>> {
    const order: Order = [['createdAt', 'DESC']];
    const { rows, count } = await this.operationModel.findAndCountAll({
      where,
      order,
      limit: query.pageSize,
      offset: (query.page - 1) * query.pageSize,
      include: [PRODUCT_INCLUDE, USER_INCLUDE],
    });
    return {
      items: rows.map((row) => toOperationDto(row)),
      meta: buildMeta(query.page, query.pageSize, count),
    };
  }

  private async loadOperation(id: string): Promise<Operation> {
    const operation = await this.operationModel.findByPk(id, {
      include: [PRODUCT_INCLUDE, USER_INCLUDE],
    });
    if (!operation) {
      throw new NotFoundException({ error: 'not_found', message: 'Операция не найдена' });
    }
    return operation;
  }

  private validateRecipient(input: OperationInput): void {
    if (input.type !== OperationType.Issue) {
      return;
    }
    const recipient = input.recipientName?.trim();
    if (!recipient) {
      throw new UnprocessableEntityException({
        error: 'validation_failed',
        message: 'Для выдачи поле recipientName обязательно',
        details: { field: 'recipientName' },
      });
    }
  }

  private isUniqueViolation(error: unknown): boolean {
    if (typeof error !== 'object' || error === null) {
      return false;
    }
    const candidate = error as { name?: string; parent?: { code?: string }; code?: string };
    return (
      candidate.name === 'SequelizeUniqueConstraintError' || candidate.parent?.code === '23505'
    );
  }
}
