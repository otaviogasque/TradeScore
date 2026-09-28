import { Body, Controller, Get, Param, Post, Put, Query , UseGuards } from '@nestjs/common';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { RequirePermission } from '../../../shared/decorators/require-permission.decorator';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { CreatePaymentsUseCase } from '../application/create-payments.use-case';
import { ListPaymentsUseCase } from '../application/list-payments.use-case';
import { UpdatePaymentUseCase } from '../application/update-payment.use-case';
import { GeneratePaymentLinkUseCase } from '../application/generate-payment-link.use-case';
import { CreatePaymentDto } from './create-payment.dto';
import { UpdatePaymentDto } from './update-payment.dto';
import { GeneratePaymentLinkDto } from './generate-payment-link.dto';
import { NegociacaoDoOperadorGuard } from '../../../shared/guards/negociacao-do-operador.guard';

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
    @CurrentUser() user: { id: string; role: string },
    @Query('customerId') customerId?: string,
    @Query('negotiationId') negotiationId?: string,
    @Query('status') status?: string,
  ) {
    const createdById = user.role === 'OPERATOR' ? user.id : undefined;
    return this.listPaymentsUseCase.execute(customerId, negotiationId, status, createdById);
  }

  @Post()
  create(@Body() dto: CreatePaymentDto, @CurrentUser() user: { id: string }) {
    return this.createPaymentsUseCase.execute(dto, user.id);
  }

  // Emitir link de pagamento é exatamente o que generate_links governa em
  // /billing/charges e no /checkout-link. Sem o gate aqui, esta rota (mais
  // antiga) era um caminho alternativo para gerar link sem a permissão — um
  // usuário com generate_links revogado individualmente passava por ela.
  @Post('generate-link')
  @RequirePermission('generate_links')
  @UseGuards(NegociacaoDoOperadorGuard)
  generateLink(@Body() dto: GeneratePaymentLinkDto, @CurrentUser() user: { id: string }) {
    return this.generatePaymentLinkUseCase.execute(dto, user.id);
  }

  @Put(':id')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  update(@Param('id') id: string, @Body() dto: UpdatePaymentDto) {
    return this.updatePaymentUseCase.execute(id, dto);
  }
}
