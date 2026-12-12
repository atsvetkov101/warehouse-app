import { IsIn, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination/pagination-query.dto';
import { OperationType } from '../operation-type';

const TYPES = ['issue', 'return', 'restock'] as const;

export class ListProductOperationsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(TYPES)
  type?: OperationType;
}
