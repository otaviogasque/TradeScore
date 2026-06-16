import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CreateReportsUseCase } from '../application/create-reports.use-case';

@UseGuards(JwtAuthGuard)
@Roles('ADMIN', 'MANAGER')
@Controller('reports')
export class ReportsController {
  constructor(private readonly createReportsUseCase: CreateReportsUseCase) {}

  @Get('summary')
  getSummary() {
    return this.createReportsUseCase.getSummary();
  }

  @Get('debtors-by-status')
  getDebtorsByStatus() {
    return this.createReportsUseCase.getDebtorsByStatus();
  }

  @Get('negotiations-by-status')
  getNegotiationsByStatus() {
    return this.createReportsUseCase.getNegotiationsByStatus();
  }

  @Get('negotiations-by-period')
  getNegotiationsByPeriod(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
  ) {
    return this.createReportsUseCase.getNegotiationsByPeriod(startDate, endDate);
  }
}
