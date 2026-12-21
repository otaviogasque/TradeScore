import { Body, Controller, ForbiddenException, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { CreateReceiptsUseCase } from '../application/create-receipts.use-case';
import { ListReceiptsUseCase } from '../application/list-receipts.use-case';
import { GetReceiptFileUseCase } from '../application/get-receipt-file.use-case';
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
    private readonly getReceiptFileUseCase: GetReceiptFileUseCase,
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
  // Com negotiationId o OPERATOR fica restrito às negociações que ele criou —
  // mesma regra de GET /negotiations/:id. Sem isso, o id de uma negociação alheia
  // (UUID, não enumerável pela interface, mas ainda assim um id) devolvia os
  // comprovantes dela com a URL do arquivo resolvida.
  //
  // customerId/installmentId (comprovantes de PARCELA, mostrados no histórico de
  // parcelas do aluno): abertos a quem já enxerga o aluno, porque alimentam a
  // tela dele — e o OPERATOR só a aluno que ele enxerga (ver receipt-scope.ts;
  // até 21/12/2026 essa checagem não existia, só o comentário).
  @Get()
  list(
    @CurrentUser() user: { id: string; role: string },
    @Query('negotiationId') negotiationId?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('installmentId') installmentId?: string,
    @Query('customerId') customerId?: string,
  ) {
    const escopado = negotiationId || installmentId || customerId;
    if (!escopado && !['ADMIN', 'DEV', 'MANAGER'].includes(user.role)) {
      throw new ForbiddenException('Acesso negado: permissão insuficiente');
    }
    const p = Math.max(1, parseInt(page ?? '1', 10) || 1);
    const l = Math.min(100, Math.max(1, parseInt(limit ?? '25', 10) || 25));
    const scopeToCreatedById = user.role === 'OPERATOR' ? user.id : undefined;
    return installmentId || customerId
      ? this.listReceiptsUseCase.execute(negotiationId, status, p, l, scopeToCreatedById, { installmentId, customerId })
      : this.listReceiptsUseCase.execute(negotiationId, status, p, l, scopeToCreatedById);
  }

  // URL do arquivo gerada na hora de abrir: a que vem na listagem expira em
  // 15 min (ver GetReceiptFileUseCase). Mesmo escopo da listagem: o OPERATOR só
  // abre comprovante de negociação que ele criou.
  @Get(':id/file')
  getFile(@Param('id') id: string, @CurrentUser() user: { id: string; role: string }) {
    const scopeToCreatedById = user.role === 'OPERATOR' ? user.id : undefined;
    return this.getReceiptFileUseCase.execute(id, scopeToCreatedById);
  }

  // Mesmo escopo da listagem: o OPERATOR só envia comprovante para negociação
  // que criou ou parcela de aluno que enxerga.
  @Post()
  create(@Body() dto: CreateReceiptDto, @CurrentUser() user: { id: string; role: string }) {
    const scopeToCreatedById = user.role === 'OPERATOR' ? user.id : undefined;
    return this.createReceiptsUseCase.execute(dto, user.id, scopeToCreatedById);
  }

  @Patch(':id/status')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  updateStatus(@Param('id') id: string, @Body() dto: UpdateReceiptStatusDto) {
    return this.updateReceiptStatusUseCase.execute(id, dto.status);
  }
}
