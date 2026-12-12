import { Body, Controller, Get, Param, Post, Query, Request } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { OperationsService } from './operations.service';
import { OperationType } from './operation-type';

type ReqContext = { headers: Record<string, string | undefined>; user?: { id: string } };

@ApiTags('operations')
@ApiBearerAuth()
@Controller('operations')
export class OperationsController {
  constructor(private readonly service: OperationsService) {}

  @Post('issue')
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  @ApiOperation({ summary: 'Выдача товара (issue)' })
  issue(
    @Request() req: ReqContext,
    @Body() body: { productId: string; quantity: number; recipientName?: string; comment?: string },
  ) {
    const input: Parameters<OperationsService['execute']>[0] = {
      type: OperationType.Issue,
      quantity: body.quantity,
      productId: body.productId,
      userId: req.user?.id ?? 'unknown',
      idempotencyKey: req.headers['idempotency-key'] ?? '',
    };
    if (body.recipientName !== undefined) input.recipientName = body.recipientName;
    if (body.comment !== undefined) input.comment = body.comment;
    return this.service.execute(input);
  }

  @Post('return')
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  @ApiOperation({ summary: 'Возврат товара (return)' })
  ret(
    @Request() req: ReqContext,
    @Body() body: { productId: string; quantity: number; recipientName?: string; comment?: string },
  ) {
    const input: Parameters<OperationsService['execute']>[0] = {
      type: OperationType.Return,
      quantity: body.quantity,
      productId: body.productId,
      userId: req.user?.id ?? 'unknown',
      idempotencyKey: req.headers['idempotency-key'] ?? '',
    };
    if (body.recipientName !== undefined) input.recipientName = body.recipientName;
    if (body.comment !== undefined) input.comment = body.comment;
    return this.service.execute(input);
  }

  @Post('restock')
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  @ApiOperation({ summary: 'Дозагрузка товара (restock, admin only)' })
  restock(
    @Request() req: ReqContext,
    @Body() body: { productId: string; quantity: number; recipientName?: string; comment?: string },
  ) {
    const input: Parameters<OperationsService['execute']>[0] = {
      type: OperationType.Restock,
      quantity: body.quantity,
      productId: body.productId,
      userId: req.user?.id ?? 'unknown',
      idempotencyKey: req.headers['idempotency-key'] ?? '',
    };
    if (body.recipientName !== undefined) input.recipientName = body.recipientName;
    if (body.comment !== undefined) input.comment = body.comment;
    return this.service.execute(input);
  }

  @Get()
  @ApiOperation({ summary: 'Глобальный журнал операций' })
  listAll(
    @Query('page') page = 1,
    @Query('pageSize') pageSize = 20,
    @Query('type') type?: OperationType,
    @Query('productId') productId?: string,
    @Query('userId') userId?: string,
  ) {
    const filters: { type?: OperationType; productId?: string; userId?: string } = {};
    if (type !== undefined) filters.type = type;
    if (productId !== undefined) filters.productId = productId;
    if (userId !== undefined) filters.userId = userId;
    return this.service.listAll(Number(page), Number(pageSize), filters);
  }

  @Get('by-product/:productId')
  @ApiOperation({ summary: 'Журнал операций по товару' })
  listByProduct(
    @Param('productId') productId: string,
    @Query('page') page = 1,
    @Query('pageSize') pageSize = 20,
    @Query('type') type?: OperationType,
  ) {
    return this.service.listByProduct(productId, Number(page), Number(pageSize), type);
  }
}
