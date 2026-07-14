import { Controller, Get, Param, Query } from '@nestjs/common';
import { Public } from '../../../shared/decorators/public.decorator';
import { GetPublicCheckoutUseCase } from '../application/get-public-checkout.use-case';

// Único ponto de entrada do checkout público — somente leitura, protegido pelo token
// assinado (não pelo JwtAuthGuard/RolesGuard, que são bypassados via @Public()).
@Controller('public/checkout')
export class PublicCheckoutController {
  constructor(private readonly getPublicCheckoutUseCase: GetPublicCheckoutUseCase) {}

  @Get(':negotiationId')
  @Public()
  get(@Param('negotiationId') negotiationId: string, @Query('token') token?: string) {
    return this.getPublicCheckoutUseCase.execute(negotiationId, token);
  }
}
