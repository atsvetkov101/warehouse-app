import {
  Column,
  CreatedAt,
  HasMany,
  Model,
  PrimaryKey,
  Table,
  UpdatedAt,
  Unique,
} from 'sequelize-typescript';
import { DataTypes } from 'sequelize';
import { Stock } from './stock';

@Table({
  tableName: 'warehouses',
  underscored: true,
  timestamps: true,
})
export class Warehouse extends Model {
  @PrimaryKey
  @Column({ type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4 })
  declare id: string;

  @Unique
  @Column({ type: DataTypes.STRING(64), allowNull: false })
  declare name: string;

  @Unique
  @Column({ type: DataTypes.STRING(16), allowNull: false })
  declare code: string;

  @Column({ type: DataTypes.TEXT, allowNull: true })
  declare address: string | null;

  @Column({ type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true })
  declare isActive: boolean;

  @HasMany(() => Stock)
  declare stocks?: Stock[];

  @CreatedAt
  declare createdAt: Date;

  @UpdatedAt
  declare updatedAt: Date;
}
