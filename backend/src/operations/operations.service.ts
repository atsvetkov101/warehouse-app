import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { randomUUID } from 'crypto';
import { Op, Order, QueryTypes, Transaction, WhereOptions } from 'sequelize';
import { Paged, buildMeta } from '../common/pagination/paged';
import { Operation } from '../entities/operation';
import { Product } from '../entities/product';
import { Stock } from '../entities/stock';
import { User } from '../entities/user';
import { Warehouse } from '../entities/warehouse';
import { OperationDto, toOperationDto } from './operation.mapper';
import { OperationType } from './operation-type';
import { computeStockDelta, computeTransferDeltas } from './stock-delta';
import { ListOperationsQueryDto } from './dto/list-operations-query.dto';
import { ListProductOperationsQueryDto } from './dto/list-product-operations-query.dto';

export type OperationInput = {
  type: OperationType;
  productId: string;
  warehouseId: string;
  quantity: number;
  userId: string;
  idempotencyKey: string;
  recipientName?: string;
  comment?: string;
};

export type TransferInput = {
  productId: string;
  warehouseId: string;
  targetWarehouseId: string;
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
export class OperationsService {
  private readonly logger = new Logger(OperationsService.name);

  constructor(
    @InjectModel(Product) private readonly productModel: typeof Product,
    @InjectModel(Operation) private readonly operationModel: typeof Operation,
    @InjectModel(Warehouse) private readonly warehouseModel: typeof Warehouse,
    @InjectModel(Stock) private readonly stockModel: typeof Stock,
  ) {}

  /** Выполняет операцию на складе (issue/return/restock) в одной транзакции. */
  async execute(input: OperationInput): Promise<ExecuteResult> {
    this.validateRecipient(input.type, input.recipientName);

    const existing = await this.findExisting(input.idempotencyKey);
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
      const product = await this.loadActiveProduct(input.productId, transaction);
      const warehouse = await this.loadActiveWarehouse(input.warehouseId, transaction);

      const delta = computeStockDelta(input.type, input.quantity);
      const available = await this.lockStock(product.id, warehouse.id, transaction);
      if (input.type === OperationType.Issue && available < input.quantity) {
        throw this.insufficientStock(available, input.quantity, warehouse.id);
      }

      await this.applyStockDelta(product.id, warehouse.id, delta, transaction);

      const created = await this.operationModel.create(
        {
          idempotencyKey: input.idempotencyKey,
          type: input.type,
          productId: input.productId,
          userId: input.userId,
          warehouseId: warehouse.id,
          targetWarehouseId: null,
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
      const replay = await this.resolveIdempotentReplay(error, input.idempotencyKey);
      if (replay) {
        return replay;
      }
      throw error;
    }
  }

  /** Перемещение между складами (transfer): − источник, + получатель, атомарно. */
  async transfer(input: TransferInput): Promise<ExecuteResult> {
    if (input.warehouseId === input.targetWarehouseId) {
      throw new UnprocessableEntityException({
        error: 'validation_failed',
        message: 'Склад-источник и склад-получатель должны различаться',
        details: { field: 'targetWarehouseId' },
      });
    }

    const existing = await this.findExisting(input.idempotencyKey);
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
      const product = await this.loadActiveProduct(input.productId, transaction);
      const source = await this.loadActiveWarehouse(input.warehouseId, transaction);
      const target = await this.loadActiveWarehouse(input.targetWarehouseId, transaction);

      // Детерминированный порядок блокировки двух строк stocks (защита от дедлока).
      const firstId = source.id < target.id ? source.id : target.id;
      const secondId = source.id < target.id ? target.id : source.id;
      const firstQuantity = await this.lockStock(product.id, firstId, transaction);
      const secondQuantity = await this.lockStock(product.id, secondId, transaction);
      const available = source.id === firstId ? firstQuantity : secondQuantity;

      if (available < input.quantity) {
        throw this.insufficientStock(available, input.quantity, source.id);
      }

      const deltas = computeTransferDeltas(input.quantity);
      await this.applyStockDelta(product.id, source.id, deltas.source, transaction);
      await this.applyStockDelta(product.id, target.id, deltas.target, transaction);

      const created = await this.operationModel.create(
        {
          idempotencyKey: input.idempotencyKey,
          type: OperationType.Transfer,
          productId: input.productId,
          userId: input.userId,
          warehouseId: source.id,
          targetWarehouseId: target.id,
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
      const replay = await this.resolveIdempotentReplay(error, input.idempotencyKey);
      if (replay) {
        return replay;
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
    const where: WhereOptions = { productId };
    if (query.type) where['type'] = query.type;
    if (query.warehouseId) where['warehouseId'] = query.warehouseId;
    return this.paginate(query, where);
  }

  /** Глобальный журнал всех операций. */
  async listAll(query: ListOperationsQueryDto): Promise<Paged<OperationDto>> {
    const where: WhereOptions = {};
    if (query.type) where['type'] = query.type;
    if (query.productId) where['productId'] = query.productId;
    if (query.userId) where['userId'] = query.userId;
    if (query.warehouseId) where['warehouseId'] = query.warehouseId;
    if (query.targetWarehouseId) where['targetWarehouseId'] = query.targetWarehouseId;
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
      include: [PRODUCT_INCLUDE, USER_INCLUDE, WAREHOUSE_INCLUDE, TARGET_WAREHOUSE_INCLUDE],
    });
    return {
      items: rows.map((row) => toOperationDto(row)),
      meta: buildMeta(query.page, query.pageSize, count),
    };
  }

  private async loadOperation(id: string): Promise<Operation> {
    const operation = await this.operationModel.findByPk(id, {
      include: [PRODUCT_INCLUDE, USER_INCLUDE, WAREHOUSE_INCLUDE, TARGET_WAREHOUSE_INCLUDE],
    });
    if (!operation) {
      throw new NotFoundException({ error: 'not_found', message: 'Операция не найдена' });
    }
    return operation;
  }

  private async findExisting(idempotencyKey: string): Promise<Operation | null> {
    return this.operationModel.findOne({ where: { idempotencyKey } });
  }

  private async loadActiveProduct(productId: string, transaction: Transaction): Promise<Product> {
    const product = await this.productModel.findOne({
      where: { id: productId },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!product) {
      throw new NotFoundException({ error: 'not_found', message: 'Товар не найден' });
    }
    if (!product.isActive) {
      throw new ConflictException({ error: 'product_inactive', message: 'Товар неактивен' });
    }
    return product;
  }

  private async loadActiveWarehouse(
    warehouseId: string,
    transaction: Transaction,
  ): Promise<Warehouse> {
    const warehouse = await this.warehouseModel.findByPk(warehouseId, { transaction });
    if (!warehouse) {
      throw new NotFoundException({ error: 'not_found', message: 'Склад не найден' });
    }
    if (!warehouse.isActive) {
      throw new ConflictException({ error: 'warehouse_inactive', message: 'Склад неактивен' });
    }
    return warehouse;
  }

  /** Лениво создаёт строку остатка и блокирует её; возвращает текущее количество. */
  private async lockStock(
    productId: string,
    warehouseId: string,
    transaction: Transaction,
  ): Promise<number> {
    const sequelize = this.stockModel.sequelize;
    if (!sequelize) {
      throw new Error('Sequelize instance not available for transaction');
    }
    await sequelize.query(
      `INSERT INTO "stocks" ("id", "product_id", "warehouse_id", "quantity", "initial_quantity", "created_at", "updated_at")
       VALUES (:id, :productId, :warehouseId, 0, 0, now(), now())
       ON CONFLICT ("product_id", "warehouse_id") DO NOTHING`,
      { replacements: { id: randomUUID(), productId, warehouseId }, transaction },
    );
    const rows = await sequelize.query<{ quantity: number }>(
      `SELECT "quantity" FROM "stocks"
       WHERE "product_id" = :productId AND "warehouse_id" = :warehouseId FOR UPDATE`,
      { replacements: { productId, warehouseId }, type: QueryTypes.SELECT, transaction },
    );
    return rows[0]?.quantity ?? 0;
  }

  private async applyStockDelta(
    productId: string,
    warehouseId: string,
    delta: number,
    transaction: Transaction,
  ): Promise<void> {
    const sequelize = this.stockModel.sequelize;
    if (!sequelize) {
      throw new Error('Sequelize instance not available for transaction');
    }
    await sequelize.query(
      `UPDATE "stocks" SET "quantity" = "quantity" + :delta, "updated_at" = now()
       WHERE "product_id" = :productId AND "warehouse_id" = :warehouseId`,
      { replacements: { delta, productId, warehouseId }, transaction },
    );
  }

  private insufficientStock(
    available: number,
    requested: number,
    warehouseId: string,
  ): ConflictException {
    return new ConflictException({
      error: 'insufficient_stock',
      message: `Недостаточно товара на складе: доступно ${available}, запрошено ${requested}`,
      details: { available, requested, warehouseId },
    });
  }

  private async resolveIdempotentReplay(
    error: unknown,
    idempotencyKey: string,
  ): Promise<ExecuteResult | null> {
    if (!this.isUniqueViolation(error)) {
      return null;
    }
    const existing = await this.operationModel.findOne({ where: { idempotencyKey } });
    if (!existing) {
      return null;
    }
    return {
      operation: toOperationDto(await this.loadOperation(existing.id)),
      wasExisting: true,
    };
  }

  private validateRecipient(type: OperationType, recipientName?: string): void {
    if (type !== OperationType.Issue) {
      return;
    }
    const recipient = recipientName?.trim();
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
