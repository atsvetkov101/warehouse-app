import { Body, Controller, Get, Headers, HttpStatus, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { requireIdempotencyKey } from '../common/idempotency/idempotency-key';
import { AuthenticatedUser } from '../common/types/authenticated-user';
import { RoleName } from '../common/types/role-name';
import { CreateOperationDto } from './dto/create-operation.dto';
import { ListOperationsQueryDto } from './dto/list-operations-query.dto';
import { TransferOperationDto } from './dto/transfer-operation.dto';
import { OperationType } from './operation-type';
import { OperationInput, OperationsService, TransferInput } from './operations.service';

@ApiTags('operations')
@ApiBearerAuth()
@Controller('operations')
export class OperationsController {
  constructor(private readonly service: OperationsService) {}

  @Post('issue')
  @Roles(RoleName.Admin, RoleName.Employee)
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  @ApiOperation({ summary: 'Выдача товара (issue)' })
  issue(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateOperationDto,
    @Headers('idempotency-key') key: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.run(OperationType.Issue, user, dto, key, res);
  }

  @Post('return')
  @Roles(RoleName.Admin, RoleName.Employee)
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  @ApiOperation({ summary: 'Возврат товара (return)' })
  ret(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateOperationDto,
    @Headers('idempotency-key') key: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.run(OperationType.Return, user, dto, key, res);
  }

  @Post('restock')
  @Roles(RoleName.Admin)
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  @ApiOperation({ summary: 'Дозагрузка товара (restock, admin only)' })
  restock(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateOperationDto,
    @Headers('idempotency-key') key: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.run(OperationType.Restock, user, dto, key, res);
  }

  @Post('transfer')
  @Roles(RoleName.Admin, RoleName.Employee)
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  @ApiOperation({ summary: 'Перемещение товара между складами (transfer)' })
  async transfer(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: TransferOperationDto,
    @Headers('idempotency-key') key: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const input: TransferInput = {
      productId: dto.productId,
      warehouseId: dto.warehouseId,
      targetWarehouseId: dto.targetWarehouseId,
      quantity: dto.quantity,
      userId: user.id,
      idempotencyKey: requireIdempotencyKey(key),
    };
    if (dto.recipientName !== undefined) input.recipientName = dto.recipientName;
    if (dto.comment !== undefined) input.comment = dto.comment;

    const result = await this.service.transfer(input);
    res.status(result.wasExisting ? HttpStatus.OK : HttpStatus.CREATED);
    return result.operation;
  }

  @Get()
  @ApiOperation({ summary: 'Глобальный журнал операций' })
  listAll(@Query() query: ListOperationsQueryDto) {
    return this.service.listAll(query);
  }

  private async run(
    type: OperationType,
    user: AuthenticatedUser,
    dto: CreateOperationDto,
    key: string | undefined,
    res: Response,
  ) {
    const input: OperationInput = {
      type,
      productId: dto.productId,
      warehouseId: dto.warehouseId,
      quantity: dto.quantity,
      userId: user.id,
      idempotencyKey: requireIdempotencyKey(key),
    };
    if (dto.recipientName !== undefined) input.recipientName = dto.recipientName;
    if (dto.comment !== undefined) input.comment = dto.comment;

    const result = await this.service.execute(input);
    res.status(result.wasExisting ? HttpStatus.OK : HttpStatus.CREATED);
    return result.operation;
  }
}
