import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/decorators/roles.decorator';
import { RoleName } from '../common/types/role-name';
import { CategoriesService } from './categories.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { ListCategoriesQueryDto } from './dto/list-categories-query.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@ApiTags('categories')
@ApiBearerAuth()
@Controller('categories')
export class CategoriesController {
  constructor(private readonly service: CategoriesService) {}

  @Get()
  @ApiOperation({ summary: 'Список категорий' })
  list(@Query() query: ListCategoriesQueryDto) {
    return this.service.list(query);
  }

  @Post()
  @Roles(RoleName.Admin)
  @ApiOperation({ summary: 'Создать категорию (admin)' })
  create(@Body() dto: CreateCategoryDto) {
    return this.service.create(dto);
  }

  @Put(':id')
  @Roles(RoleName.Admin)
  @ApiOperation({ summary: 'Обновить категорию (admin)' })
  update(@Param('id') id: string, @Body() dto: UpdateCategoryDto) {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  @Roles(RoleName.Admin)
  @HttpCode(204)
  @ApiOperation({ summary: 'Удалить категорию (admin)' })
  async remove(@Param('id') id: string): Promise<void> {
    await this.service.remove(id);
  }
}
