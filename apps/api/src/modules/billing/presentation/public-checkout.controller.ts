import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../../shared/decorators/public.decorator';
import { GetPublicCheckoutUseCase } from '../application/get-public-checkout.use-case';
import { SubmitPublicCieloCardPaymentUseCase } from '../application/submit-public-cielo-card-payment.use-case';
import { CapturePaypalOrderChargeUseCase } from '../application/capture-paypal-order-charge.use-case';
import { CreatePublicCieloCardChargeDto } from './create-public-cielo-card-charge.dto';

// Único ponto de entrada do checkout público — protegido pelo token assinado (não
// pelo JwtAuthGuard/RolesGuard, que são bypassados via @Public()). Escopado por
// cobrança (chargeId), não por negociação — cada forma de pagamento configurada
// tem seu próprio link/página pública, nunca uma lista com todas juntas.
@Controller('public/charges')
export class PublicCheckoutController {
  constructor(
    private readonly getPublicCheckoutUseCase: GetPublicCheckoutUseCase,
    private readonly submitPublicCieloCardPaymentUseCase: SubmitPublicCieloCardPaymentUseCase,
    private readonly capturePaypalOrderChargeUseCase: CapturePaypalOrderChargeUseCase,
  ) {}

  @Get(':chargeId')
  @Public()
  get(@Param('chargeId') chargeId: string, @Query('token') token?: string) {
    return this.getPublicCheckoutUseCase.execute(chargeId, token);
  }

  // Resolve uma cobrança de cartão via Cielo que o operador já criou de antemão
  // (PENDING, sem externalChargeId) — não cria uma cobrança nova.
  //
  // Limite bem mais rígido que o padrão global (100/min) — este endpoint recebe dado
  // de cartão de um cliente não autenticado, e um limite apertado reduz o espaço para
  // "card testing" (tentativa automatizada de vários números de cartão em sequência).
  @Post(':chargeId/cielo/card')
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  payWithCielo(
    @Param('chargeId') chargeId: string,
    @Query('token') token: string | undefined,
    @Body() dto: CreatePublicCieloCardChargeDto,
  ) {
    return this.submitPublicCieloCardPaymentUseCase.execute(chargeId, token, dto.card);
  }

  // Chamado pela página de retorno do PayPal (depois que o cliente aprova a order
  // no site do PayPal e é redirecionado de volta) — captura o pagamento de verdade.
  @Post(':chargeId/paypal/capture')
  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  capturePaypal(@Param('chargeId') chargeId: string, @Query('token') token: string | undefined) {
    return this.capturePaypalOrderChargeUseCase.execute(chargeId, token);
  }
}
