import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DashboardService } from './dashboard.service';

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
  topIssued(@Query('period') period = '7d', @Query('limit') limit = 10) {
    return this.service.topIssued(period, Number(limit));
  }

  @Get('activity')
  @ApiOperation({ summary: 'Лента активности' })
  activity(@Query('period') period = '7d', @Query('limit') limit = 20) {
    return this.service.activity(period, Number(limit));
  }
}
