import { Controller, Get, Param } from '@nestjs/common';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { GenerateCheckoutLinkUseCase } from '../application/generate-checkout-link.use-case';

// Endpoint interno (protegido) usado pelo operador para obter o link público de
// pagamento de uma negociação — distinto do endpoint público em public-checkout.controller.ts.
@Controller('billing/negotiations/:negotiationId/checkout-link')
export class CheckoutLinkController {
  constructor(private readonly generateCheckoutLinkUseCase: GenerateCheckoutLinkUseCase) {}

  @Get()
  @Roles('ADMIN', 'DEV', 'MANAGER')
  generate(@Param('negotiationId') negotiationId: string) {
    return this.generateCheckoutLinkUseCase.execute(negotiationId);
  }
}
