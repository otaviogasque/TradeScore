import { Body, Controller, Headers, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { Public } from '../../../shared/decorators/public.decorator';
import { HandleAsaasWebhookUseCase } from '../application/handle-asaas-webhook.use-case';

// Rota /api/public/* — sem sessão/cookie, autenticado pelo token fixo que a Asaas
// devolve no header "asaas-access-token" (configurado junto com o webhook em
// Configurações > Webhooks no painel da Asaas).
@Controller('public/webhooks/asaas')
export class AsaasWebhookController {
  constructor(private readonly handleAsaasWebhookUseCase: HandleAsaasWebhookUseCase) {}

  @Post()
  @Public()
  @HttpCode(HttpStatus.OK)
  handle(@Headers('asaas-access-token') accessToken: string | undefined, @Body() body: any) {
    return this.handleAsaasWebhookUseCase.execute(accessToken, body);
  }
}
