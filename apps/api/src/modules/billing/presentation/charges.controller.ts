import { Body, Controller, Get, Param, Post , UseGuards } from '@nestjs/common';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { RequirePermission } from '../../../shared/decorators/require-permission.decorator';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { CreateChargeUseCase } from '../application/create-charge.use-case';
import { CancelChargeUseCase } from '../application/cancel-charge.use-case';
import { GetChargeUseCase } from '../application/get-charge.use-case';
import { RegisterPaymentAttemptUseCase } from '../application/register-payment-attempt.use-case';
import { CreatePixChargeUseCase } from '../application/create-pix-charge.use-case';
import { CreateBoletoChargeUseCase } from '../application/create-boleto-charge.use-case';
import { CreateCardChargeUseCase } from '../application/create-card-charge.use-case';
import { RefreshChargeStatusUseCase } from '../application/refresh-charge-status.use-case';
import { ConfirmManualChargeUseCase } from '../application/confirm-manual-charge.use-case';
import { CreateChargeDto } from './create-charge.dto';
import { RegisterPaymentAttemptDto } from './register-payment-attempt.dto';
import { CreateGatewayChargeDto } from './create-gateway-charge.dto';
import { NegociacaoDoOperadorGuard } from '../../../shared/guards/negociacao-do-operador.guard';

@Controller('billing/charges')
export class ChargesController {
  constructor(
    private readonly createChargeUseCase: CreateChargeUseCase,
    private readonly cancelChargeUseCase: CancelChargeUseCase,
    private readonly getChargeUseCase: GetChargeUseCase,
    private readonly registerPaymentAttemptUseCase: RegisterPaymentAttemptUseCase,
    private readonly createPixChargeUseCase: CreatePixChargeUseCase,
    private readonly createBoletoChargeUseCase: CreateBoletoChargeUseCase,
    private readonly createCardChargeUseCase: CreateCardChargeUseCase,
    private readonly refreshChargeStatusUseCase: RefreshChargeStatusUseCase,
    private readonly confirmManualChargeUseCase: ConfirmManualChargeUseCase,
  ) {}

  // Emissão DIRETA de cobrança, com valor livre no corpo: só ADMIN/DEV (VULN-006,
  // 02/10/2026). O operador emitia por aqui R$ 100 numa negociação de R$ 1.000,
  // pulando a conferência da soma que a geração por negociação faz
  // (POST /billing/negotiations/:id/charge-plans). Nenhuma tela usa estas rotas;
  // ficam para suporte, e toda chamada fica na auditoria.
  @Post()
  @Roles('ADMIN', 'DEV')
  @RequirePermission('generate_links')
  @UseGuards(NegociacaoDoOperadorGuard)
  create(@Body() dto: CreateChargeDto) {
    return this.createChargeUseCase.execute(dto);
  }

  @Post('pix')
  @Roles('ADMIN', 'DEV')
  @RequirePermission('generate_links')
  @UseGuards(NegociacaoDoOperadorGuard)
  createPix(@Body() dto: CreateGatewayChargeDto) {
    return this.createPixChargeUseCase.execute(dto);
  }

  @Post('boleto')
  @Roles('ADMIN', 'DEV')
  @RequirePermission('generate_links')
  @UseGuards(NegociacaoDoOperadorGuard)
  createBoleto(@Body() dto: CreateGatewayChargeDto) {
    return this.createBoletoChargeUseCase.execute(dto);
  }

  @Post('card')
  @Roles('ADMIN', 'DEV')
  @RequirePermission('generate_links')
  @UseGuards(NegociacaoDoOperadorGuard)
  createCard(@Body() dto: CreateGatewayChargeDto) {
    return this.createCardChargeUseCase.execute(dto);
  }

  @Post(':id/cancel')
  @Roles('ADMIN', 'DEV')
  cancel(@Param('id') id: string) {
    return this.cancelChargeUseCase.execute(id);
  }

  @Post(':id/refresh')
  @Roles('ADMIN', 'DEV')
  refresh(@Param('id') id: string) {
    return this.refreshChargeStatusUseCase.execute(id);
  }

  // Confirmação manual (cobrança gateway=MANUAL) — mesmo grupo de papéis do
  // módulo receipts (validar/rejeitar comprovante), já que exige um comprovante
  // validado antes de aceitar.
  @Post(':id/confirm-manual')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  confirmManual(@Param('id') id: string, @CurrentUser() user: { id: string }) {
    return this.confirmManualChargeUseCase.execute(id, user.id);
  }

  @Get(':id')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  get(@Param('id') id: string) {
    return this.getChargeUseCase.execute(id);
  }

  @Post(':id/attempts')
  @Roles('ADMIN', 'DEV')
  registerAttempt(@Param('id') id: string, @Body() dto: RegisterPaymentAttemptDto) {
    return this.registerPaymentAttemptUseCase.execute(id, dto);
  }
}
