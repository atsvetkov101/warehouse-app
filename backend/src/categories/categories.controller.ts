import { Controller, Get, Post, Put, Delete, Param, Query, Body } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CategoriesService } from './categories.service';

@ApiTags('categories')
@ApiBearerAuth()
@Controller('categories')
export class CategoriesController {
  constructor(private readonly service: CategoriesService) {}

  @Get()
  @ApiOperation({ summary: 'Список категорий' })
  list(@Query('page') page = 1, @Query('pageSize') pageSize = 20) {
    return this.service.list(Number(page), Number(pageSize));
  }

  @Post()
  @ApiOperation({ summary: 'Создать категорию (admin)' })
  create(@Body() body: { name: string; description?: string }) {
    return this.service.create(body);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Обновить категорию (admin)' })
  update(@Param('id') id: string, @Body() body: { name: string; description?: string }) {
    return this.service.update(id, body);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Удалить категорию (admin)' })
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
