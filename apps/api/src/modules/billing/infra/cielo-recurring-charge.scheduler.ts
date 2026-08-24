import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ProcessCieloRecurringChargesUseCase } from '../application/process-cielo-recurring-charges.use-case';

/**
 * Gatilho automático da recorrência via cartão Cielo (recobra os ciclos vencidos
 * usando o cardToken tokenizado no 1º ciclo). Desabilitado por padrão
 * (CIELO_RECURRING_ENABLED != 'true') para não recobrar cartões reais em
 * ambientes onde essa variável não foi explicitamente configurada.
 */
@Injectable()
export class CieloRecurringChargeScheduler {
  private readonly logger = new Logger(CieloRecurringChargeScheduler.name);

  constructor(private readonly processCieloRecurringChargesUseCase: ProcessCieloRecurringChargesUseCase) {}

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async handleDailyRecurringCharges() {
    if (process.env.CIELO_RECURRING_ENABLED !== 'true') {
      this.logger.debug('CIELO_RECURRING_ENABLED != "true" — recorrência Cielo automática pulada.');
      return;
    }
    try {
      const result = await this.processCieloRecurringChargesUseCase.execute();
      this.logger.log(
        `Recorrência Cielo: ${result.processed} ciclo(s) processado(s), ${result.succeeded} confirmado(s), ${result.skipped} suspenso(s) por blacklist, ${result.failed} falhado(s).`,
      );
    } catch (error: any) {
      this.logger.error(`Recorrência Cielo diária falhou: ${error?.message}`, error?.stack);
    }
  }
}
