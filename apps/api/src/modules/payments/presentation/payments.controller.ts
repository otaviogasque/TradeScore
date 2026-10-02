import { Body, Controller, Get, Param, Post, Put, Query , UseGuards } from '@nestjs/common';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { RequirePermission } from '../../../shared/decorators/require-permission.decorator';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { ListPaymentsUseCase } from '../application/list-payments.use-case';
import { UpdatePaymentUseCase } from '../application/update-payment.use-case';
import { GeneratePaymentLinkUseCase } from '../application/generate-payment-link.use-case';
import { UpdatePaymentDto } from './update-payment.dto';
import { GeneratePaymentLinkDto } from './generate-payment-link.dto';
import { NegociacaoDoOperadorGuard } from '../../../shared/guards/negociacao-do-operador.guard';

@Controller('payments')
export class PaymentsController {
  constructor(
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

  // Havia aqui POST /payments "cru" (removido em 02/10/2026, VULN-006): sem papel,
  // sem permissão e sem checar de quem era a negociação, gravava um link de
  // pagamento com o VALOR, a URL e até o STATUS que o corpo mandasse. Dava para
  // pôr um link qualquer — inclusive de phishing — na negociação de outro operador,
  // onde ele aparecia para ser copiado e enviado ao aluno. Nenhuma tela o usava;
  // link de pagamento sai só por POST /payments/generate-link.

  // Emitir link de pagamento é exatamente o que generate_links governa em
  // /billing/charges e no /checkout-link. Sem o gate aqui, esta rota (mais
  // antiga) era um caminho alternativo para gerar link sem a permissão — um
  // usuário com generate_links revogado individualmente passava por ela.
  // Emissão DIRETA de cobrança, com valor livre no corpo: só ADMIN/DEV (VULN-006,
  // 02/10/2026). O operador emitia por aqui R$ 100 numa negociação de R$ 1.000,
  // pulando a conferência da soma que a geração por negociação faz
  // (POST /billing/negotiations/:id/charge-plans). Nenhuma tela usa estas rotas;
  // ficam para suporte, e toda chamada fica na auditoria.
  @Post('generate-link')
  @Roles('ADMIN', 'DEV')
  @RequirePermission('generate_links')
  @UseGuards(NegociacaoDoOperadorGuard)
  generateLink(@Body() dto: GeneratePaymentLinkDto, @CurrentUser() user: { id: string }) {
    return this.generatePaymentLinkUseCase.execute(dto, user.id);
  }

  // Só confirma o pagamento de um link legado, e só com comprovante validado na
  // negociação — ver UpdatePaymentDto e UpdatePaymentUseCase.
  @Put(':id')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  update(@Param('id') id: string, @Body() dto: UpdatePaymentDto) {
    return this.updatePaymentUseCase.execute(id, dto);
  }
}
