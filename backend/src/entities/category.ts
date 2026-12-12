import { Column, CreatedAt, Model, PrimaryKey, Table, Unique } from 'sequelize-typescript';
import { DataTypes } from 'sequelize';

@Table({
  tableName: 'categories',
  underscored: true,
  timestamps: true,
  updatedAt: false,
})
export class Category extends Model {
  @PrimaryKey
  @Column({ type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4 })
  declare id: string;

  @Unique
  @Column({ type: DataTypes.STRING(64), allowNull: false })
  declare name: string;

  @Column({ type: DataTypes.TEXT, allowNull: true })
  declare description: string | null;

  @CreatedAt
  declare createdAt: Date;
}
