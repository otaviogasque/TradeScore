import { Module } from '@nestjs/common';
import { ReportsController } from './presentation/reports.controller';
import { CreateReportsUseCase } from './application/create-reports.use-case';
import { ReportsRepository } from './infra/reports.repository';

@Module({
  controllers: [ReportsController],
  providers: [CreateReportsUseCase, ReportsRepository],
  exports: [ReportsRepository],
})
export class ReportsModule {}
