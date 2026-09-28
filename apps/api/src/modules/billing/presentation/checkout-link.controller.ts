import { Controller, Get, Param , UseGuards } from '@nestjs/common';
import { RequirePermission } from '../../../shared/decorators/require-permission.decorator';
import { GenerateCheckoutLinkUseCase } from '../application/generate-checkout-link.use-case';
import { NegociacaoDoOperadorGuard } from '../../../shared/guards/negociacao-do-operador.guard';

// Endpoint interno (protegido) usado pelo operador para obter o link público de
// pagamento de UMA cobrança específica — distinto do endpoint público em
// public-checkout.controller.ts. Cada cobrança da negociação tem o seu próprio link.
@Controller('billing/charges/:chargeId/checkout-link')
export class CheckoutLinkController {
  constructor(private readonly generateCheckoutLinkUseCase: GenerateCheckoutLinkUseCase) {}

  @Get()
  @RequirePermission('generate_links')
  @UseGuards(NegociacaoDoOperadorGuard)
  generate(@Param('chargeId') chargeId: string) {
    return this.generateCheckoutLinkUseCase.execute(chargeId);
  }
}
