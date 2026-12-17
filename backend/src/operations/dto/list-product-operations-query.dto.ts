import { IsIn, IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination/pagination-query.dto';
import { OPERATION_TYPES, OperationType } from '../operation-type';

export class ListProductOperationsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(OPERATION_TYPES)
  type?: OperationType;

  @IsOptional()
  @IsUUID()
  warehouseId?: string;
}
