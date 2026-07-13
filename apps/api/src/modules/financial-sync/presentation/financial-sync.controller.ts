import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { RunFinancialSyncUseCase } from '../application/run-financial-sync.use-case';
import { GetSyncRunUseCase } from '../application/get-sync-run.use-case';
import { ListSyncRunsUseCase } from '../application/list-sync-runs.use-case';
import { TriggerSyncDto } from './trigger-sync.dto';

@Controller('financial-sync')
export class FinancialSyncController {
  constructor(
    private readonly runFinancialSyncUseCase: RunFinancialSyncUseCase,
    private readonly getSyncRunUseCase: GetSyncRunUseCase,
    private readonly listSyncRunsUseCase: ListSyncRunsUseCase,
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
}
