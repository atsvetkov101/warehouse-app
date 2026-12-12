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
import { Role } from './role';

@Table({
  tableName: 'users',
  underscored: true,
  timestamps: true,
})
export class User extends Model {
  @PrimaryKey
  @Column({ type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4 })
  declare id: string;

  @Unique
  @Column({ type: DataTypes.STRING(32), allowNull: false })
  declare username: string;

  @Column({ type: DataTypes.STRING(100), allowNull: false })
  declare passwordHash: string;

  @Column({ type: DataTypes.STRING(64), allowNull: false })
  declare displayName: string;

  @ForeignKey(() => Role)
  @Column(DataTypes.UUID)
  declare roleId: string;

  @BelongsTo(() => Role)
  declare role?: Role;

  @Column({ type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true })
  declare isActive: boolean;

  @CreatedAt
  declare createdAt: Date;

  @UpdatedAt
  declare updatedAt: Date;
}
