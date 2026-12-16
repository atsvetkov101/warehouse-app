import {
  BelongsTo,
  Column,
  CreatedAt,
  ForeignKey,
  Model,
  PrimaryKey,
  Table,
  UpdatedAt,
} from 'sequelize-typescript';
import { DataTypes } from 'sequelize';
import { Product } from './product';
import { Warehouse } from './warehouse';

@Table({
  tableName: 'stocks',
  underscored: true,
  timestamps: true,
})
export class Stock extends Model {
  @PrimaryKey
  @Column({ type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4 })
  declare id: string;

  @ForeignKey(() => Product)
  @Column(DataTypes.UUID)
  declare productId: string;

  @BelongsTo(() => Product)
  declare product?: Product;

  @ForeignKey(() => Warehouse)
  @Column(DataTypes.UUID)
  declare warehouseId: string;

  @BelongsTo(() => Warehouse)
  declare warehouse?: Warehouse;

  @Column({ type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 })
  declare quantity: number;

  @Column({ type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 })
  declare initialQuantity: number;

  @CreatedAt
  declare createdAt: Date;

  @UpdatedAt
  declare updatedAt: Date;
}
