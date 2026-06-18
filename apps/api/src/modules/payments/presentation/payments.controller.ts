import { Body, Controller, Get, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { CreatePaymentsUseCase } from '../application/create-payments.use-case';
import { ListPaymentsUseCase } from '../application/list-payments.use-case';
import { UpdatePaymentUseCase } from '../application/update-payment.use-case';
import { GeneratePaymentLinkUseCase } from '../application/generate-payment-link.use-case';
import { CreatePaymentDto } from './create-payment.dto';
import { UpdatePaymentDto } from './update-payment.dto';
import { GeneratePaymentLinkDto } from './generate-payment-link.dto';

@UseGuards(JwtAuthGuard)
@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly createPaymentsUseCase: CreatePaymentsUseCase,
    private readonly listPaymentsUseCase: ListPaymentsUseCase,
    private readonly updatePaymentUseCase: UpdatePaymentUseCase,
    private readonly generatePaymentLinkUseCase: GeneratePaymentLinkUseCase,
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

  @Post('generate-link')
  generateLink(@Body() dto: GeneratePaymentLinkDto, @CurrentUser() user: { id: string }) {
    return this.generatePaymentLinkUseCase.execute(dto, user.id);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() dto: UpdatePaymentDto) {
    return this.updatePaymentUseCase.execute(id, dto);
  }
}
