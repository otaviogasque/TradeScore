import { Controller, Get, Param } from '@nestjs/common';
import { RequirePermission } from '../../../shared/decorators/require-permission.decorator';
import { GenerateCheckoutLinkUseCase } from '../application/generate-checkout-link.use-case';

// Endpoint interno (protegido) usado pelo operador para obter o link público de
// pagamento de UMA cobrança específica — distinto do endpoint público em
// public-checkout.controller.ts. Cada cobrança da negociação tem o seu próprio link.
@Controller('billing/charges/:chargeId/checkout-link')
export class CheckoutLinkController {
  constructor(private readonly generateCheckoutLinkUseCase: GenerateCheckoutLinkUseCase) {}

  @Get()
  @RequirePermission('generate_links')
  generate(@Param('chargeId') chargeId: string) {
    return this.generateCheckoutLinkUseCase.execute(chargeId);
  }
}
