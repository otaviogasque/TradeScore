import { Injectable, Logger } from '@nestjs/common';
import { createHash } from 'crypto';
import { Prisma } from '@prisma/client';
import { ChargesRepository } from '../infra/charges.repository';
import { CieloAdapter } from '../infra/cielo.adapter';
import { isBlacklisted } from '../../customers/domain/blacklist-rules';

// Roda diariamente (ver CieloRecurringChargeScheduler): recobra, usando o cardToken
// tokenizado no 1º ciclo, todo ciclo Cielo recorrente que já venceu. Uma falha num
// ciclo (cartão expirado, sem limite, etc.) marca só aquela Charge como FAILED e
// segue pros próximos — nunca aborta o lote inteiro por causa de um cliente.
@Injectable()
export class ProcessCieloRecurringChargesUseCase {
  private readonly logger = new Logger(ProcessCieloRecurringChargesUseCase.name);

  constructor(
    private readonly chargesRepository: ChargesRepository,
    private readonly cielo: CieloAdapter,
  ) {}

  async execute(now: Date = new Date()): Promise<{ processed: number; succeeded: number; skipped: number; failed: number }> {
    const dueCharges = await this.chargesRepository.findDueCieloRecurringCharges(now);

    let succeeded = 0;
    let failed = 0;
    let skipped = 0;

    for (const charge of dueCharges) {
      // Cliente na blacklist: PULA o ciclo, sem tocar no cartão e sem marcar
      // FAILED. É o caso que mais justifica a blacklist existir — alguém entra
      // nela por falecimento ou ação judicial no meio de uma recorrência, e o
      // agendador continuaria passando o cartão todo mês.
      //
      // Deixar PENDING em vez de FAILED é deliberado: blacklist SUSPENDE a
      // cobrança, não cancela o acordo. Se a marca for removida, o ciclo é
      // cobrado na próxima execução. Quem quer encerrar de fato cancela a
      // cobrança (cancelPendingByPlanId), que é uma decisão diferente.
      if (isBlacklisted(charge.payment.customer)) {
        this.logger.warn(
          `Ciclo recorrente Cielo suspenso (charge ${charge.id}): cliente na blacklist`,
        );
        skipped++;
        continue;
      }

      const cardToken = (charge.metadata as { cardToken?: string }).cardToken as string;
      const externalReference = createHash('sha256').update(`${charge.id}:CIELO_RECURRING_CYCLE`).digest('hex');

      try {
        const result = await this.cielo.createTokenizedCardCharge({
          customer: { name: charge.payment.customer.name, email: charge.payment.customer.email },
          amount: Number(charge.amount),
          externalReference,
          cardToken,
        });

        await this.chargesRepository.resolveWithGatewayResult(charge.id, {
          externalChargeId: result.externalChargeId,
          status: result.status,
          raw: result.raw as Prisma.InputJsonValue,
        });

        if (result.status === 'CONFIRMED') succeeded++;
        else failed++;
      } catch (error: any) {
        this.logger.error(`Ciclo recorrente Cielo falhou (charge ${charge.id}): ${error?.message}`, error?.stack);
        await this.chargesRepository.applyStatusFromGateway(
          charge.id,
          'FAILED',
          { error: String(error?.message ?? error) } as Prisma.InputJsonValue,
        );
        failed++;
      }
    }

    return { processed: dueCharges.length, succeeded, skipped, failed };
  }
}
