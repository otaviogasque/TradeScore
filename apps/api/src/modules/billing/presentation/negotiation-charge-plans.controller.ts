import { Body, Controller, Param, Post } from '@nestjs/common';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { GenerateNegotiationChargesUseCase } from '../application/generate-negotiation-charges.use-case';
import { GenerateNegotiationChargesDto } from './generate-negotiation-charges.dto';

@Controller('billing/negotiations/:negotiationId/charge-plans')
export class NegotiationChargePlansController {
  constructor(
    private readonly generateNegotiationChargesUseCase: GenerateNegotiationChargesUseCase,
  ) {}

  @Post()
  @Roles('ADMIN', 'DEV')
  generate(
    @Param('negotiationId') negotiationId: string,
    @Body() dto: GenerateNegotiationChargesDto,
  ) {
    return this.generateNegotiationChargesUseCase.execute(negotiationId, dto.items);
  }
}
