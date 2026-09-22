import { Controller, Get, Param, Query } from '@nestjs/common';
import { PaymentStatus } from '@prisma/client';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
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
  // Sem @Roles: o operador emite a cobrança (`generate_links`) e precisa ver o
  // que emitiu. Quem limita é o escopo — ele só lê clientes da carteira dele,
  // mesma regra do GET /customers/:id. As outras duas rotas abaixo seguem
  // restritas: são visão global, não o extrato de um cliente.
  @Get('overview')
  overview(
    @Query('customerId') customerId: string,
    @CurrentUser() user: { id: string; role: string },
  ) {
    const createdById = user.role === 'OPERATOR' ? user.id : undefined;
    return this.getCustomerPaymentsOverviewUseCase.execute(customerId, createdById);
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
