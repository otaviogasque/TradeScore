import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { GenerateNegotiationChargesUseCase } from '../application/generate-negotiation-charges.use-case';
import { ListNegotiationChargePlansUseCase } from '../application/list-negotiation-charge-plans.use-case';
import { GenerateNegotiationChargesDto } from './generate-negotiation-charges.dto';

@Controller('billing/negotiations/:negotiationId/charge-plans')
export class NegotiationChargePlansController {
  constructor(
    private readonly generateNegotiationChargesUseCase: GenerateNegotiationChargesUseCase,
    private readonly listNegotiationChargePlansUseCase: ListNegotiationChargePlansUseCase,
  ) {}

  @Post()
  @Roles('ADMIN', 'DEV')
  generate(
    @Param('negotiationId') negotiationId: string,
    @Body() dto: GenerateNegotiationChargesDto,
  ) {
    return this.generateNegotiationChargesUseCase.execute(negotiationId, dto.items);
  }

  // Lista TODO item configurado na negociação (inclusive os "manuais", que nunca
  // viram uma Charge de gateway) — usado pra tela de gerenciamento mostrar mesmo o
  // que não gerou link/cobrança automática.
  @Get()
  @Roles('ADMIN', 'DEV', 'MANAGER')
  list(@Param('negotiationId') negotiationId: string) {
    return this.listNegotiationChargePlansUseCase.execute(negotiationId);
  }
}
