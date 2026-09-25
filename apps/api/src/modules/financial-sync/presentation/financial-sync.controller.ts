import { Body, Controller, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { Public } from '../../../shared/decorators/public.decorator';
import { CronAuthGuard } from '../../../shared/guards/cron-auth.guard';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { RunFinancialSyncUseCase } from '../application/run-financial-sync.use-case';
import { GetSyncRunUseCase } from '../application/get-sync-run.use-case';
import { ListSyncRunsUseCase } from '../application/list-sync-runs.use-case';
import { ForceFailSyncRunUseCase } from '../application/force-fail-sync-run.use-case';
import { ListSyncRunRecordsUseCase } from '../application/list-sync-run-records.use-case';
import { TriggerSyncDto } from './trigger-sync.dto';
import { SyncRecordAction } from '@prisma/client';
import { SemTimeout } from '../../../shared/decorators/sem-timeout.decorator';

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
  @SemTimeout()
  run(@Body() dto: TriggerSyncDto, @CurrentUser() user: { id: string }) {
    return this.runFinancialSyncUseCase.execute(dto.type ?? 'DAILY_INCREMENTAL', user.id);
  }

  /**
   * Entrada do agendador da Vercel (ver vercel.json). Existe separada de
   * `run` porque não há usuário logado numa chamada de cron — a autenticação é
   * o segredo em CRON_SECRET, não o JWT.
   *
   * O @Cron do FinancialSyncScheduler não substitui isto: em ambiente
   * serverless o processo não sobrevive entre requisições, então um agendador
   * em memória não dispara.
   *
   * É GET apesar de disparar escrita porque o agendador da Vercel só emite GET.
   * O que protege contra disparo acidental é o CronAuthGuard, não o verbo.
   */
  @Get('cron')
  @Public()
  @UseGuards(CronAuthGuard)
  @SemTimeout()
  @HttpCode(200)
  runFromCron() {
    return this.runFinancialSyncUseCase.execute('DAILY_INCREMENTAL');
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
