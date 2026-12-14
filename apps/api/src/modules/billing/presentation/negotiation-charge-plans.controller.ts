import { Body, Controller, Get, Param, Post , UseGuards } from '@nestjs/common';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { GenerateNegotiationChargesUseCase } from '../application/generate-negotiation-charges.use-case';
import { ListNegotiationChargePlansUseCase } from '../application/list-negotiation-charge-plans.use-case';
import { ReleaseDeferredBoletosService } from '../application/release-deferred-boletos.service';
import { GenerateNegotiationChargesDto } from './generate-negotiation-charges.dto';
import { NegociacaoDoOperadorGuard } from '../../../shared/guards/negociacao-do-operador.guard';
import { RequirePermission } from '../../../shared/decorators/require-permission.decorator';

@Controller('billing/negotiations/:negotiationId/charge-plans')
export class NegotiationChargePlansController {
  constructor(
    private readonly generateNegotiationChargesUseCase: GenerateNegotiationChargesUseCase,
    private readonly listNegotiationChargePlansUseCase: ListNegotiationChargePlansUseCase,
    private readonly releaseDeferredBoletosService: ReleaseDeferredBoletosService,
  ) {}

  // E a rota que a tela de negociacao usa para gerar as cobrancas/links. Ate
  // 28/09/2026 era @Roles('ADMIN','DEV'): a decisao de 14/08 ("quem cria a
  // negociacao tambem emite a cobranca") trocou as rotas diretas de cobranca
  // para `generate_links`, mas esta ficou para tras — e operador e gestor
  // levavam 403 justamente no botao que usam.
  @Post()
  @RequirePermission('generate_links')
  @UseGuards(NegociacaoDoOperadorGuard)
  generate(
    @Param('negotiationId') negotiationId: string,
    @Body() dto: GenerateNegotiationChargesDto,
  ) {
    return this.generateNegotiationChargesUseCase.execute(negotiationId, dto.items);
  }

  // Lançamento da renegociação: gera os boletos futuros que estavam aguardando
  // entrada paga + termo OK. Roda sozinho quando o termo é marcado ou a entrada é
  // confirmada; esta rota é o botão da tela para tentar de novo. Mesma permissão
  // de gerar cobrança. Devolve 200 com `blocker` quando ainda não dá para liberar.
  @Post('release')
  @RequirePermission('generate_links')
  @UseGuards(NegociacaoDoOperadorGuard)
  release(@Param('negotiationId') negotiationId: string) {
    return this.releaseDeferredBoletosService.release(negotiationId);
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
