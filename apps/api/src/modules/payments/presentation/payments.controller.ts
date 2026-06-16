import { Body, Controller, Get, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { CreatePaymentsUseCase } from '../application/create-payments.use-case';
import { ListPaymentsUseCase } from '../application/list-payments.use-case';
import { UpdatePaymentUseCase } from '../application/update-payment.use-case';
import { CreatePaymentDto, UpdatePaymentDto } from './payments.dto';

@UseGuards(JwtAuthGuard)
@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly createPaymentsUseCase: CreatePaymentsUseCase,
    private readonly listPaymentsUseCase: ListPaymentsUseCase,
    private readonly updatePaymentUseCase: UpdatePaymentUseCase,
  ) {}

  @Get()
  list(
    @Query('debtorId') debtorId?: string,
    @Query('negotiationId') negotiationId?: string,
    @Query('status') status?: string,
  ) {
    return this.listPaymentsUseCase.execute(debtorId, negotiationId, status);
  }

  @Post()
  create(@Body() dto: CreatePaymentDto, @CurrentUser() user: { id: string }) {
    return this.createPaymentsUseCase.execute(dto, user.id);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() dto: UpdatePaymentDto) {
    return this.updatePaymentUseCase.execute(id, dto);
  }
}
