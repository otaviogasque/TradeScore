import { Body, Controller, Post , UseGuards } from '@nestjs/common';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { RequirePermission } from '../../../shared/decorators/require-permission.decorator';
import { CreateCieloCardChargeUseCase } from '../application/create-cielo-card-charge.use-case';
import { CreatePendingCieloCardChargeUseCase } from '../application/create-pending-cielo-card-charge.use-case';
import { CreateCieloCardChargeDto } from './create-cielo-card-charge.dto';
import { CreatePendingCieloCardChargeDto } from './create-pending-cielo-card-charge.dto';
import { NegociacaoDoOperadorGuard } from '../../../shared/guards/negociacao-do-operador.guard';

// Caminho paralelo e explícito para a Cielo — não passa pelo token
// PAYMENT_GATEWAY_ADAPTER (que continua vinculado só à AsaasAdapter). Nenhuma
// rota/endpoint existente é alterada por esta adição.
@Controller('billing/charges/cielo')
export class CieloChargesController {
  constructor(
    private readonly createCieloCardChargeUseCase: CreateCieloCardChargeUseCase,
    private readonly createPendingCieloCardChargeUseCase: CreatePendingCieloCardChargeUseCase,
  ) {}

  // Cobrança imediata, assistida pelo operador (ex.: cliente lê o número do cartão
  // por telefone) — dados do cartão já vêm no corpo, cobrado na hora.
  @Post('card')
  @RequirePermission('generate_links')
  @UseGuards(NegociacaoDoOperadorGuard)
  createCard(@Body() dto: CreateCieloCardChargeDto) {
    return this.createCieloCardChargeUseCase.execute(dto);
  }

  // Cria a cobrança sem dado de cartão (PENDING) — o operador escolhe Cielo como
  // método/valor, igual ao cartão Asaas, e envia o link do checkout público para o
  // cliente preencher o cartão depois (ver SubmitPublicCieloCardPaymentUseCase).
  @Post('card-link')
  @RequirePermission('generate_links')
  @UseGuards(NegociacaoDoOperadorGuard)
  createPendingCard(@Body() dto: CreatePendingCieloCardChargeDto) {
    return this.createPendingCieloCardChargeUseCase.execute(dto);
  }
}
