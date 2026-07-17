import { Body, Controller, Post } from '@nestjs/common';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CreateCieloCardChargeUseCase } from '../application/create-cielo-card-charge.use-case';
import { CreatePendingCieloCardChargeUseCase } from '../application/create-pending-cielo-card-charge.use-case';
import { CreateCieloCardChargeDto } from './create-cielo-card-charge.dto';
import { CreatePendingCieloCardChargeDto } from './create-pending-cielo-card-charge.dto';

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
  @Roles('ADMIN', 'DEV')
  createCard(@Body() dto: CreateCieloCardChargeDto) {
    return this.createCieloCardChargeUseCase.execute(dto);
  }

  // Cria a cobrança já com checkoutUrl (Checkout Cielo hospedado) — o operador
  // escolhe Cielo como método/valor, igual ao cartão Asaas/PayPal, e envia o link
  // do checkout público; o cliente final digita o cartão na página da própria
  // Cielo, nunca no nosso backend (ver CreatePendingCieloCardChargeUseCase).
  @Post('card-link')
  @Roles('ADMIN', 'DEV')
  createPendingCard(@Body() dto: CreatePendingCieloCardChargeDto) {
    return this.createPendingCieloCardChargeUseCase.execute(dto);
  }
}
