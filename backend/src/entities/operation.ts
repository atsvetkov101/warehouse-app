import {
  BelongsTo,
  Column,
  CreatedAt,
  ForeignKey,
  Model,
  PrimaryKey,
  Table,
  Unique,
} from 'sequelize-typescript';
import { DataTypes } from 'sequelize';
import { Product } from './product';
import { User } from './user';
import { Warehouse } from './warehouse';
import { OperationType } from '../operations/operation-type';

@Table({
  tableName: 'operations',
  underscored: true,
  timestamps: true,
  updatedAt: false,
})
export class Operation extends Model {
  @PrimaryKey
  @Column({ type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4 })
  declare id: string;

  @Unique
  @Column({ type: DataTypes.UUID, allowNull: false, field: 'idempotency_key' })
  declare idempotencyKey: string;

  @Column({ type: DataTypes.STRING(16), allowNull: false })
  declare type: OperationType;

  @ForeignKey(() => Product)
  @Column(DataTypes.UUID)
  declare productId: string;

  @BelongsTo(() => Product)
  declare product?: Product;

  @ForeignKey(() => User)
  @Column(DataTypes.UUID)
  declare userId: string;

  @BelongsTo(() => User)
  declare user?: User;

  @ForeignKey(() => Warehouse)
  @Column({ type: DataTypes.UUID, allowNull: false })
  declare warehouseId: string;

  @BelongsTo(() => Warehouse, { foreignKey: 'warehouseId', as: 'warehouse' })
  declare warehouse?: Warehouse;

  @Column({ type: DataTypes.UUID, allowNull: true })
  declare targetWarehouseId: string | null;

  @BelongsTo(() => Warehouse, { foreignKey: 'targetWarehouseId', as: 'targetWarehouse' })
  declare targetWarehouse?: Warehouse;

  @Column({ type: DataTypes.STRING(128), allowNull: true })
  declare recipientName: string | null;

  @Column({ type: DataTypes.INTEGER, allowNull: false })
  declare quantity: number;

  @Column({ type: DataTypes.TEXT, allowNull: true })
  declare comment: string | null;

  @CreatedAt
  declare createdAt: Date;
}
