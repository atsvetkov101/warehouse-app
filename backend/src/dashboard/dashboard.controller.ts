import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DashboardService } from './dashboard.service';
import { ActivityQueryDto } from './dto/activity-query.dto';
import { TopIssuedQueryDto } from './dto/top-issued-query.dto';

@ApiTags('dashboard')
@ApiBearerAuth()
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly service: DashboardService) {}

  @Get('summary')
  @ApiOperation({ summary: 'Сводка по складу' })
  summary() {
    return this.service.summary();
  }

  @Get('top-issued')
  @ApiOperation({ summary: 'Топ товаров по выдаче' })
  topIssued(@Query() query: TopIssuedQueryDto) {
    return this.service.topIssued(query);
  }

  @Get('activity')
  @ApiOperation({ summary: 'Лента активности' })
  activity(@Query() query: ActivityQueryDto) {
    return this.service.activity(query);
  }
}
