import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { RunFinancialSyncUseCase } from '../application/run-financial-sync.use-case';
import { GetSyncRunUseCase } from '../application/get-sync-run.use-case';
import { ListSyncRunsUseCase } from '../application/list-sync-runs.use-case';
import { ForceFailSyncRunUseCase } from '../application/force-fail-sync-run.use-case';
import { ListSyncRunRecordsUseCase } from '../application/list-sync-run-records.use-case';
import { TriggerSyncDto } from './trigger-sync.dto';
import { SyncRecordAction } from '@prisma/client';

@Controller('financial-sync')
export class FinancialSyncController {
  constructor(
    private readonly runFinancialSyncUseCase: RunFinancialSyncUseCase,
    private readonly getSyncRunUseCase: GetSyncRunUseCase,
    private readonly listSyncRunsUseCase: ListSyncRunsUseCase,
    private readonly forceFailSyncRunUseCase: ForceFailSyncRunUseCase,
    private readonly listSyncRunRecordsUseCase: ListSyncRunRecordsUseCase,
  ) {}

  @Post('run')
  @Roles('ADMIN', 'DEV')
  run(@Body() dto: TriggerSyncDto, @CurrentUser() user: { id: string }) {
    return this.runFinancialSyncUseCase.execute(dto.type ?? 'DAILY_INCREMENTAL', user.id);
  }

  @Get('runs')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  list(@Query('limit') limit?: string) {
    return this.listSyncRunsUseCase.execute(limit ? Number(limit) : undefined);
  }

  @Get('runs/:id')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  get(@Param('id') id: string) {
    return this.getSyncRunUseCase.execute(id);
  }

  @Get('runs/:id/records')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  listRecords(
    @Param('id') id: string,
    @Query('action') action?: SyncRecordAction,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.listSyncRunRecordsUseCase.execute(id, {
      action,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('runs/:id/force-fail')
  @Roles('ADMIN', 'DEV')
  forceFail(@Param('id') id: string) {
    return this.forceFailSyncRunUseCase.execute(id);
  }
}
