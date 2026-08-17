import { Body, Controller, ForbiddenException, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { CreateReceiptsUseCase } from '../application/create-receipts.use-case';
import { ListReceiptsUseCase } from '../application/list-receipts.use-case';
import { UpdateReceiptStatusUseCase } from '../application/update-receipt-status.use-case';
import { CreateReceiptDto } from './create-receipt.dto';
import { UpdateReceiptStatusDto } from './update-receipt-status.dto';

@UseGuards(JwtAuthGuard)
@Controller('receipts')
export class ReceiptsController {
  constructor(
    private readonly createReceiptsUseCase: CreateReceiptsUseCase,
    private readonly listReceiptsUseCase: ListReceiptsUseCase,
    private readonly updateReceiptStatusUseCase: UpdateReceiptStatusUseCase,
  ) {}

  // A listagem SEM negotiationId varre os comprovantes de TODA a base — é a fila
  // de validação, e cada item volta com a URL resolvida do arquivo (comprovante
  // tem nome, valor e, com frequência, dado bancário). Não havia restrição
  // nenhuma: qualquer usuário autenticado, inclusive um operador escopado à
  // própria carteira, listava tudo. Fechado em 14/08/2026 para quem de fato valida
  // (ADMIN/DEV/MANAGER), alinhado com a tela, que só tem ações de validar/rejeitar.
  //
  // Com negotiationId a chamada segue aberta a qualquer autenticado, porque é ela
  // que alimenta o modal de comprovantes da negociação, usado pelo operador no
  // fluxo normal (enviar e acompanhar o próprio comprovante).
  //
  // PENDENTE: com o id de uma negociação alheia em mãos ainda é possível ler os
  // comprovantes dela. O id é UUID e GET /negotiations/:id já é escopado, então
  // não há como obtê-lo pela interface — mas o escopo por dono da negociação
  // continua faltando aqui. Exige injetar a consulta de negociação neste módulo.
  @Get()
  list(
    @CurrentUser() user: { id: string; role: string },
    @Query('negotiationId') negotiationId?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    if (!negotiationId && !['ADMIN', 'DEV', 'MANAGER'].includes(user.role)) {
      throw new ForbiddenException('Acesso negado: permissão insuficiente');
    }
    const p = Math.max(1, parseInt(page ?? '1', 10) || 1);
    const l = Math.min(100, Math.max(1, parseInt(limit ?? '25', 10) || 25));
    return this.listReceiptsUseCase.execute(negotiationId, status, p, l);
  }

  @Post()
  create(@Body() dto: CreateReceiptDto) {
    return this.createReceiptsUseCase.execute(dto);
  }

  @Patch(':id/status')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  updateStatus(@Param('id') id: string, @Body() dto: UpdateReceiptStatusDto) {
    return this.updateReceiptStatusUseCase.execute(id, dto.status);
  }
}
