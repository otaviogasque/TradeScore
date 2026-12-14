import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { NegotiationAdvanceService } from '../application/negotiation-advance.service';
import { CreateNegotiationAdvanceDto } from './create-negotiation-advance.dto';
import { NegociacaoDoOperadorGuard } from '../../../shared/guards/negociacao-do-operador.guard';
import { RequirePermission } from '../../../shared/decorators/require-permission.decorator';

// Adiantamento de parcelas com desconto (ver billing/domain/negotiation-advance.ts).
// Mesma permissão e guarda de gerar cobrança: quem emite as cobranças da
// negociação é quem emite o adiantamento.
@Controller('billing/negotiations/:negotiationId/advance')
export class NegotiationAdvanceController {
  constructor(private readonly advanceService: NegotiationAdvanceService) {}

  // Simulação: quais parcelas entram, valor de face, desconto e valor a pagar.
  // Sem `installments`, só devolve o máximo possível e se há adiantamento pendente.
  @Get()
  @RequirePermission('generate_links')
  @UseGuards(NegociacaoDoOperadorGuard)
  preview(@Param('negotiationId') negotiationId: string, @Query('installments') installments?: string) {
    const n = installments ? Number.parseInt(installments, 10) : undefined;
    return this.advanceService.preview(negotiationId, Number.isFinite(n) ? n : undefined);
  }

  @Post()
  @RequirePermission('generate_links')
  @UseGuards(NegociacaoDoOperadorGuard)
  create(@Param('negotiationId') negotiationId: string, @Body() dto: CreateNegotiationAdvanceDto) {
    return this.advanceService.create(negotiationId, dto);
  }
}
