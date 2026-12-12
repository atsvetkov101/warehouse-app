import { IsIn, IsISO8601, IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination/pagination-query.dto';
import { OperationType } from '../operation-type';

const TYPES = ['issue', 'return', 'restock'] as const;

export class ListOperationsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(TYPES)
  type?: OperationType;

  @IsOptional()
  @IsUUID()
  productId?: string;

  @IsOptional()
  @IsUUID()
  userId?: string;

  @IsOptional()
  @IsISO8601()
  from?: string;

  @IsOptional()
  @IsISO8601()
  to?: string;
}
