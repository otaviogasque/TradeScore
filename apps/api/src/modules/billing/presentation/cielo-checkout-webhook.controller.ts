import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { Public } from '../../../shared/decorators/public.decorator';
import { HandleCieloCheckoutNotificationUseCase } from '../application/handle-cielo-checkout-notification.use-case';

// Rota /api/public/* — sem sessão/cookie. A Cielo não assina/autentica essa
// notificação (ver comentário em HandleCieloCheckoutNotificationUseCase), então
// a segurança vem inteiramente de nunca confiar no corpo — o use case sempre
// confirma o status real de volta na Cielo antes de aplicar qualquer mudança.
@Controller('public/webhooks/cielo-checkout')
export class CieloCheckoutWebhookController {
  constructor(private readonly handleCieloCheckoutNotificationUseCase: HandleCieloCheckoutNotificationUseCase) {}

  @Post()
  @Public()
  @HttpCode(HttpStatus.OK)
  handle(@Body() body: any) {
    return this.handleCieloCheckoutNotificationUseCase.execute(body);
  }
}
