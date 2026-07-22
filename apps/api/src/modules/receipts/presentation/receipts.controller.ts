import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CreateReceiptsUseCase } from '../application/create-receipts.use-case';
import { ListReceiptsUseCase } from '../application/list-receipts.use-case';
import { UpdateReceiptStatusUseCase } from '../application/update-receipt-status.use-case';
import { CreateReceiptDto } from './create-receipt.dto';
import { UpdateReceiptStatusDto } from './update-receipt-status.dto';

@UseGuards(JwtAuthGuard)
@Controller('receipts')
export class ReceiptsController {
  constructor(
    private readonly createReceiptsUseCase: CreateReceiptsUseCase,
    private readonly listReceiptsUseCase: ListReceiptsUseCase,
    private readonly updateReceiptStatusUseCase: UpdateReceiptStatusUseCase,
  ) {}

  @Get()
  list(
    @Query('negotiationId') negotiationId?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const p = Math.max(1, parseInt(page ?? '1', 10) || 1);
    const l = Math.min(100, Math.max(1, parseInt(limit ?? '25', 10) || 25));
    return this.listReceiptsUseCase.execute(negotiationId, status, p, l);
  }

  @Post()
  create(@Body() dto: CreateReceiptDto) {
    return this.createReceiptsUseCase.execute(dto);
  }

  @Patch(':id/status')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  updateStatus(@Param('id') id: string, @Body() dto: UpdateReceiptStatusDto) {
    return this.updateReceiptStatusUseCase.execute(id, dto.status);
  }
}
