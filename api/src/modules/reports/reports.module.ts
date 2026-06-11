import { Module } from '@nestjs/common';
import { ReportsController } from './presentation/reports.controller';
import { ListReportsUseCase } from './application/list-reports.use-case';

@Module({
    controllers: [ReportsController],
    providers: [ListReportsUseCase],
})
export class ReportsModule { }