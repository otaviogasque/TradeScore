import { Controller, Get, Param, Query } from '@nestjs/common';
import { PaymentStatus } from '@prisma/client';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { ListPaymentsUseCase } from '../application/list-payments.use-case';
import { GetPaymentHistoryUseCase } from '../application/get-payment-history.use-case';
import { GetCustomerPaymentsOverviewUseCase } from '../application/get-customer-payments-overview.use-case';

@Controller('billing/payments')
export class PaymentsController {
  constructor(
    private readonly listPaymentsUseCase: ListPaymentsUseCase,
    private readonly getPaymentHistoryUseCase: GetPaymentHistoryUseCase,
    private readonly getCustomerPaymentsOverviewUseCase: GetCustomerPaymentsOverviewUseCase,
  ) {}

  // Antes de :id/history de propósito — "overview" nunca bate com esse
  // pattern (2 segmentos), mas mantém a leitura clara de que é uma rota fixa.
  @Get('overview')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  overview(@Query('customerId') customerId: string) {
    return this.getCustomerPaymentsOverviewUseCase.execute(customerId);
  }

  @Get()
  @Roles('ADMIN', 'DEV', 'MANAGER')
  list(
    @Query('customerId') customerId?: string,
    @Query('negotiationId') negotiationId?: string,
    @Query('status') status?: PaymentStatus,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.listPaymentsUseCase.execute({
      customerId,
      negotiationId,
      status,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get(':id/history')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  history(@Param('id') id: string) {
    return this.getPaymentHistoryUseCase.execute(id);
  }
}
