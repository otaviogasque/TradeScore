import { Module } from '@nestjs/common';
import { FinancialSyncController } from './presentation/financial-sync.controller';
import { RunFinancialSyncUseCase } from './application/run-financial-sync.use-case';
import { GetSyncRunUseCase } from './application/get-sync-run.use-case';
import { ListSyncRunsUseCase } from './application/list-sync-runs.use-case';
import { ForceFailSyncRunUseCase } from './application/force-fail-sync-run.use-case';
import { ListSyncRunRecordsUseCase } from './application/list-sync-run-records.use-case';
import { BigQueryInadimplentesAdapter } from './infra/bigquery-inadimplentes.adapter';
import { SyncRunsRepository } from './infra/sync-runs.repository';
import { SyncSourceRecordsRepository } from './infra/sync-source-records.repository';
import { SyncLockRepository } from './infra/sync-lock.repository';
import { FinancialSyncScheduler } from './infra/financial-sync.scheduler';
import { CustomersModule } from '../customers/customers.module';
import { FinancialTitlesModule } from '../financial-titles/financial-titles.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [CustomersModule, FinancialTitlesModule, NotificationsModule],
  controllers: [FinancialSyncController],
  providers: [
    RunFinancialSyncUseCase,
    GetSyncRunUseCase,
    ListSyncRunsUseCase,
    ForceFailSyncRunUseCase,
    ListSyncRunRecordsUseCase,
    BigQueryInadimplentesAdapter,
    SyncRunsRepository,
    SyncSourceRecordsRepository,
    SyncLockRepository,
    FinancialSyncScheduler,
  ],
})
export class FinancialSyncModule {}
