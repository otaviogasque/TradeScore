import { Body, Controller, Headers, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { Public } from '../../../shared/decorators/public.decorator';
import { HandlePaypalWebhookUseCase } from '../application/handle-paypal-webhook.use-case';

// Rota /api/public/* — sem token assinado nosso (o PayPal não tem como carregar um),
// a autenticidade vem inteiramente da verificação de assinatura feita no use-case.
// Tipos de evento sem tratamento definido respondem 200 normalmente (não é erro,
// só não fazem nada) — só assinatura inválida vira 401 de verdade.
@Controller('public/webhooks/paypal')
export class PaypalWebhookController {
  constructor(private readonly handlePaypalWebhookUseCase: HandlePaypalWebhookUseCase) {}

  @Post()
  @Public()
  @HttpCode(HttpStatus.OK)
  handle(@Headers() headers: Record<string, string>, @Body() body: any) {
    return this.handlePaypalWebhookUseCase.execute(
      {
        transmissionId: headers['paypal-transmission-id'],
        transmissionTime: headers['paypal-transmission-time'],
        certUrl: headers['paypal-cert-url'],
        authAlgo: headers['paypal-auth-algo'],
        transmissionSig: headers['paypal-transmission-sig'],
      },
      body,
    );
  }
}
