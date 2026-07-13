import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { RunFinancialSyncUseCase } from '../application/run-financial-sync.use-case';

/**
 * Gatilho automático da sincronização diária. Desabilitado por padrão
 * (FINANCIAL_SYNC_ENABLED != 'true') para não disparar contra o BigQuery real
 * em ambientes onde essa variável não foi explicitamente configurada.
 */
@Injectable()
export class FinancialSyncScheduler {
  private readonly logger = new Logger(FinancialSyncScheduler.name);

  constructor(private readonly runFinancialSyncUseCase: RunFinancialSyncUseCase) {}

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async handleDailyIncremental() {
    if (process.env.FINANCIAL_SYNC_ENABLED !== 'true') {
      this.logger.debug('FINANCIAL_SYNC_ENABLED != "true" — sincronização automática pulada.');
      return;
    }
    try {
      await this.runFinancialSyncUseCase.execute('DAILY_INCREMENTAL');
    } catch (error: any) {
      this.logger.error(`Sincronização diária falhou: ${error?.message}`, error?.stack);
    }
  }
}
