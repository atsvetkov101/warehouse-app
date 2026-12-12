import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ListProductOperationsQueryDto } from './dto/list-product-operations-query.dto';
import { OperationsService } from './operations.service';

@ApiTags('operations')
@ApiBearerAuth()
@Controller('products')
export class ProductOperationsController {
  constructor(private readonly service: OperationsService) {}

  @Get(':productId/operations')
  @ApiOperation({ summary: 'Журнал операций по товару' })
  listByProduct(
    @Param('productId') productId: string,
    @Query() query: ListProductOperationsQueryDto,
  ) {
    return this.service.listByProduct(productId, query);
  }
}
