import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ProductsService } from './products.service';

@ApiTags('products')
@ApiBearerAuth()
@Controller('products')
export class ProductsController {
  constructor(private readonly service: ProductsService) {}

  @Get()
  @ApiOperation({ summary: 'Список товаров (поиск, фильтры)' })
  list(
    @Query('page') page = 1,
    @Query('pageSize') pageSize = 20,
    @Query('name') name?: string,
    @Query('sku') sku?: string,
    @Query('categoryId') categoryId?: string,
    @Query('inStock') inStock?: string,
    @Query('isActive') isActive?: string,
  ) {
    const params: Parameters<ProductsService['list']>[0] = {
      page: Number(page),
      pageSize: Number(pageSize),
    };
    if (name !== undefined) params.name = name;
    if (sku !== undefined) params.sku = sku;
    if (categoryId !== undefined) params.categoryId = categoryId;
    if (inStock === 'true') params.inStock = true;
    if (inStock === 'false') params.inStock = false;
    if (isActive === 'true') params.isActive = true;
    if (isActive === 'false') params.isActive = false;
    return this.service.list(params);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Карточка товара' })
  get(@Param('id') id: string) {
    return this.service.get(id);
  }

  @Post()
  @ApiOperation({ summary: 'Создать товар (admin)' })
  create(
    @Body()
    body: {
      name: string;
      sku?: string;
      categoryId: string;
      unit: string;
      initialStock: number;
    },
  ) {
    return this.service.create(body);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Редактировать товар (admin)' })
  update(
    @Param('id') id: string,
    @Body()
    body: { name?: string; sku?: string; categoryId?: string; unit?: string; isActive?: boolean },
  ) {
    return this.service.update(id, body);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Мягкое удаление товара (admin)' })
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
