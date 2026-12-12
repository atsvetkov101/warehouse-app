import { Column, CreatedAt, Model, PrimaryKey, Table, Unique } from 'sequelize-typescript';
import { DataTypes } from 'sequelize';

@Table({
  tableName: 'roles',
  underscored: true,
  timestamps: true,
  updatedAt: false,
})
export class Role extends Model {
  @PrimaryKey
  @Column({ type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4 })
  declare id: string;

  @Unique
  @Column({ type: DataTypes.STRING(32), allowNull: false })
  declare name: string;

  @Column({ type: DataTypes.TEXT, allowNull: true })
  declare description: string | null;

  @CreatedAt
  declare createdAt: Date;
}
