import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/decorators/roles.decorator';
import { RoleName } from '../common/types/role-name';
import { CreateWarehouseDto } from './dto/create-warehouse.dto';
import { ListStocksQueryDto } from './dto/list-stocks-query.dto';
import { ListWarehousesQueryDto } from './dto/list-warehouses-query.dto';
import { UpdateWarehouseDto } from './dto/update-warehouse.dto';
import { WarehousesService } from './warehouses.service';

@ApiTags('warehouses')
@ApiBearerAuth()
@Controller('warehouses')
export class WarehousesController {
  constructor(private readonly service: WarehousesService) {}

  @Get()
  @ApiOperation({ summary: 'Список складов' })
  list(@Query() query: ListWarehousesQueryDto) {
    return this.service.list(query);
  }

  @Get(':warehouseId/stocks')
  @ApiOperation({ summary: 'Остатки товаров на складе' })
  listStocks(@Param('warehouseId') warehouseId: string, @Query() query: ListStocksQueryDto) {
    return this.service.listStocks(warehouseId, query);
  }

  @Post()
  @Roles(RoleName.Admin)
  @ApiOperation({ summary: 'Создать склад (admin)' })
  create(@Body() dto: CreateWarehouseDto) {
    return this.service.create(dto);
  }

  @Put(':id')
  @Roles(RoleName.Admin)
  @ApiOperation({ summary: 'Обновить склад (admin)' })
  update(@Param('id') id: string, @Body() dto: UpdateWarehouseDto) {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  @Roles(RoleName.Admin)
  @ApiOperation({ summary: 'Деактивировать склад (admin)' })
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
