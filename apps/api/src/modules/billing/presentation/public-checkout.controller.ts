import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../../shared/decorators/public.decorator';
import { GetPublicCheckoutUseCase } from '../application/get-public-checkout.use-case';
import { CreatePublicCieloCardChargeUseCase } from '../application/create-public-cielo-card-charge.use-case';
import { CreatePublicCieloCardChargeDto } from './create-public-cielo-card-charge.dto';

// Único ponto de entrada do checkout público — protegido pelo token assinado (não
// pelo JwtAuthGuard/RolesGuard, que são bypassados via @Public()).
@Controller('public/checkout')
export class PublicCheckoutController {
  constructor(
    private readonly getPublicCheckoutUseCase: GetPublicCheckoutUseCase,
    private readonly createPublicCieloCardChargeUseCase: CreatePublicCieloCardChargeUseCase,
  ) {}

  @Get(':negotiationId')
  @Public()
  get(@Param('negotiationId') negotiationId: string, @Query('token') token?: string) {
    return this.getPublicCheckoutUseCase.execute(negotiationId, token);
  }

  // Limite bem mais rígido que o padrão global (100/min) — este endpoint recebe dado
  // de cartão de um cliente não autenticado, e um limite apertado reduz o espaço para
  // "card testing" (tentativa automatizada de vários números de cartão em sequência).
  @Post(':negotiationId/cielo/card')
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  payWithCielo(
    @Param('negotiationId') negotiationId: string,
    @Query('token') token: string | undefined,
    @Body() dto: CreatePublicCieloCardChargeDto,
  ) {
    return this.createPublicCieloCardChargeUseCase.execute(negotiationId, token, dto.card);
  }
}
