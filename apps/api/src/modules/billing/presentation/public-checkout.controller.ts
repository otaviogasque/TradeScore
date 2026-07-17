import { Controller, Get, Param, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../../shared/decorators/public.decorator';
import { GetPublicCheckoutUseCase } from '../application/get-public-checkout.use-case';
import { CapturePaypalOrderChargeUseCase } from '../application/capture-paypal-order-charge.use-case';

// Único ponto de entrada do checkout público — protegido pelo token assinado (não
// pelo JwtAuthGuard/RolesGuard, que são bypassados via @Public()). Escopado por
// cobrança (chargeId), não por negociação — cada forma de pagamento configurada
// tem seu próprio link/página pública, nunca uma lista com todas juntas.
//
// Cartão via Cielo NÃO tem mais um endpoint de submissão aqui — a cobrança já nasce
// com checkoutUrl (ver CreatePendingCieloCardChargeUseCase) e o cliente final é
// redirecionado pra página hospedada da Cielo, mesmo modelo do cartão Asaas/PayPal.
// Existia um POST :chargeId/cielo/card que recebia PAN/CVV direto aqui; removido
// após migração pro Checkout Cielo (reduz o escopo de PCI-DSS pra SAQ A).
@Controller('public/charges')
export class PublicCheckoutController {
  constructor(
    private readonly getPublicCheckoutUseCase: GetPublicCheckoutUseCase,
    private readonly capturePaypalOrderChargeUseCase: CapturePaypalOrderChargeUseCase,
  ) {}

  @Get(':chargeId')
  @Public()
  get(@Param('chargeId') chargeId: string, @Query('token') token?: string) {
    return this.getPublicCheckoutUseCase.execute(chargeId, token);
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
