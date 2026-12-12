import {
  BelongsTo,
  Column,
  CreatedAt,
  ForeignKey,
  Model,
  PrimaryKey,
  Table,
  UpdatedAt,
  Unique,
} from 'sequelize-typescript';
import { DataTypes } from 'sequelize';
import { Category } from './category';

@Table({
  tableName: 'products',
  underscored: true,
  timestamps: true,
})
export class Product extends Model {
  @PrimaryKey
  @Column({ type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4 })
  declare id: string;

  @Column({ type: DataTypes.STRING(128), allowNull: false })
  declare name: string;

  @Unique
  @Column({ type: DataTypes.STRING(64), allowNull: true })
  declare sku: string | null;

  @ForeignKey(() => Category)
  @Column(DataTypes.UUID)
  declare categoryId: string;

  @BelongsTo(() => Category)
  declare category?: Category;

  @Column({ type: DataTypes.STRING(16), allowNull: false })
  declare unit: string;

  @Column({ type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 })
  declare stockCount: number;

  @Column({ type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 })
  declare initialStock: number;

  @Column({ type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true })
  declare isActive: boolean;

  @CreatedAt
  declare createdAt: Date;

  @UpdatedAt
  declare updatedAt: Date;
}
