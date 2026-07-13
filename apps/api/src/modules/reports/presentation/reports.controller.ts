import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { GetReportSummaryUseCase } from '../application/get-report-summary.use-case';
import { ListReportsUseCase } from '../application/list-reports.use-case';

@UseGuards(JwtAuthGuard)
@Roles('ADMIN', 'DEV', 'MANAGER')
@Controller('reports')
export class ReportsController {
  constructor(
    private readonly getReportSummaryUseCase: GetReportSummaryUseCase,
    private readonly listReportsUseCase: ListReportsUseCase,
  ) {}

  @Get('summary')
  getSummary(@CurrentUser() user: { id: string }) {
    return this.getReportSummaryUseCase.execute(user.id);
  }

  @Get('financial-titles-by-status')
  getFinancialTitlesByStatus() {
    return this.listReportsUseCase.getFinancialTitlesByStatus();
  }

  @Get('negotiations-by-status')
  getNegotiationsByStatus() {
    return this.listReportsUseCase.getNegotiationsByStatus();
  }

  @Get('negotiations-by-period')
  getNegotiationsByPeriod(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
  ) {
    return this.listReportsUseCase.getNegotiationsByPeriod(startDate, endDate);
  }

  // Configuração do embed de BI — nunca exposta via NEXT_PUBLIC_* (isso vazaria a
  // URL interna no bundle JS público). Fica só em variável de ambiente do servidor.
  @Get('bi-config')
  getBiConfig() {
    const url = process.env.BI_URL ?? '';
    const embedType = (process.env.BI_EMBED_TYPE === 'link' ? 'link' : 'iframe') as 'iframe' | 'link';
    return { url, embedType };
  }
}
