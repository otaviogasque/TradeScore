import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { RequirePermission } from '../../../shared/decorators/require-permission.decorator';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { GetReportSummaryUseCase } from '../application/get-report-summary.use-case';
import { ListReportsUseCase } from '../application/list-reports.use-case';

@UseGuards(JwtAuthGuard)
@RequirePermission('view_reports')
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
}
