import { Module } from '@nestjs/common';
import { ReportsController } from './presentation/reports.controller';
import { GetReportSummaryUseCase } from './application/get-report-summary.use-case';
import { ListReportsUseCase } from './application/list-reports.use-case';
import { ReportsRepository } from './infra/reports.repository';

@Module({
  controllers: [ReportsController],
  providers: [GetReportSummaryUseCase, ListReportsUseCase, ReportsRepository],
  exports: [ReportsRepository],
})
export class ReportsModule {}
