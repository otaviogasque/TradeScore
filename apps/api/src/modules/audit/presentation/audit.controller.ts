import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CreateAuditUseCase } from '../application/create-audit.use-case';
import { ListAuditUseCase } from '../application/list-audit.use-case';
import { GetAuditStatsUseCase } from '../application/get-audit-stats.use-case';
import { CreateAuditDto } from './create-audit.dto';

@UseGuards(JwtAuthGuard)
@Controller('audit')
export class AuditController {
  constructor(
    private readonly createAuditUseCase: CreateAuditUseCase,
    private readonly listAuditUseCase: ListAuditUseCase,
    private readonly getAuditStatsUseCase: GetAuditStatsUseCase,
  ) {}

  // Fechado para MANAGER em 14/08/2026: a tela de Auditoria nunca apareceu para
  // gestor (PERMISSIONS.gestor.audit.canView = false no frontend), então o acesso
  // aqui era um caminho aberto sem tela correspondente. Decidido manter a
  // auditoria restrita a ADMIN/DEV e alinhar as duas pontas na regra mais
  // restritiva. Reabrir aqui E no frontend, juntos, se isso mudar.
  @Get()
  @Roles('ADMIN', 'DEV')
  list(
    @Query('userId') userId?: string,
    // `module` pode vir com vários valores separados por vírgula — a tela
    // expande um módulo normalizado pros seus valores crus/legados.
    @Query('module') module?: string,
    @Query('action') action?: string,
    @Query('search') search?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const p = Math.max(1, parseInt(page ?? '1', 10) || 1);
    const l = Math.min(100, Math.max(1, parseInt(limit ?? '25', 10) || 25));
    const modules = module?.trim() ? module.split(',').map((m) => m.trim()).filter(Boolean) : undefined;
    const s = search?.trim() || undefined;
    return this.listAuditUseCase.execute({ userId, modules, action, search: s, startDate, endDate }, p, l);
  }

  // Mesma regra do @Get() acima — os cards e as opções dos filtros da tela de
  // Auditoria vêm daqui, então os dois têm de andar juntos.
  @Get('stats')
  @Roles('ADMIN', 'DEV')
  stats() {
    return this.getAuditStatsUseCase.execute();
  }

  @Post()
  create(@Body() dto: CreateAuditDto, @CurrentUser() user: { id: string }) {
    return this.createAuditUseCase.execute(dto, user.id);
  }
}
