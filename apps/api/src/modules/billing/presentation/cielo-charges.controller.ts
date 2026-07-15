import { Body, Controller, Post } from '@nestjs/common';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CreateCieloCardChargeUseCase } from '../application/create-cielo-card-charge.use-case';
import { CreateCieloCardChargeDto } from './create-cielo-card-charge.dto';

// Caminho paralelo e explícito para a Cielo — não passa pelo token
// PAYMENT_GATEWAY_ADAPTER (que continua vinculado só à AsaasAdapter). O operador
// escolhe este endpoint quando quiser processar uma cobrança de cartão via Cielo
// em vez de Asaas; nenhum endpoint/rota existente é alterado por esta adição.
@Controller('billing/charges/cielo')
export class CieloChargesController {
  constructor(private readonly createCieloCardChargeUseCase: CreateCieloCardChargeUseCase) {}

  @Post('card')
  @Roles('ADMIN', 'DEV')
  createCard(@Body() dto: CreateCieloCardChargeDto) {
    return this.createCieloCardChargeUseCase.execute(dto);
  }
}
