import { Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { Public } from '../../../shared/decorators/public.decorator';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CronAuthGuard } from '../../../shared/guards/cron-auth.guard';
import { FlushBigQueryOutboxUseCase } from '../application/flush-bigquery-outbox.use-case';
import { BigQueryOutboxRepository } from '../infra/bigquery-outbox.repository';
import { SemTimeout } from '../../../shared/decorators/sem-timeout.decorator';

@Controller('bigquery-writeback')
export class BigQueryWritebackController {
  constructor(
    private readonly flushUseCase: FlushBigQueryOutboxUseCase,
    private readonly outboxRepository: BigQueryOutboxRepository,
  ) {}

  /**
   * Chamado pelo agendador da Vercel (ver vercel.json). Sem usuário logado.
   * É GET apesar de escrever porque o agendador da Vercel só emite GET — quem
   * protege o endpoint é o CronAuthGuard, não o verbo.
   */
  @Get('flush')
  @Public()
  @UseGuards(CronAuthGuard)
  @SemTimeout()
  @HttpCode(200)
  flush() {
    return this.flushUseCase.execute();
  }

  /** Mesmo flush, sob credencial de usuário — para disparo manual e diagnóstico. */
  @Post('flush-manual')
  @Roles('ADMIN', 'DEV')
  @SemTimeout()
  @HttpCode(200)
  flushManual() {
    return this.flushUseCase.execute();
  }

  @Get('status')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  async status() {
    const counts = await this.outboxRepository.countByStatus();
    return counts.map((row) => ({ status: row.status, total: row._count._all }));
  }
}
