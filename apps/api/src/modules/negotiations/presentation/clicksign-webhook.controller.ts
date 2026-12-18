import { Body, Controller, Headers, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import { Public } from '../../../shared/decorators/public.decorator';
import { ClicksignWebhookBody, HandleClicksignWebhookUseCase } from '../application/handle-clicksign-webhook.use-case';

// Rota /api/public/* — sem sessão, autenticada pelo HMAC do header Content-Hmac
// (segredo gerado no cadastro do webhook na Clicksign).
@Controller('public/webhooks/clicksign')
export class ClicksignWebhookController {
  constructor(private readonly handleClicksignWebhook: HandleClicksignWebhookUseCase) {}

  @Post()
  @Public()
  @HttpCode(HttpStatus.OK)
  handle(@Req() req: any, @Headers('content-hmac') hmac: string | undefined, @Body() body: ClicksignWebhookBody) {
    return this.handleClicksignWebhook.execute(req.rawBody, hmac, body);
  }
}
