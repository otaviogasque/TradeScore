import { Injectable, Logger } from '@nestjs/common';
import { createHash } from 'crypto';
import { Prisma } from '@prisma/client';
import { ChargesRepository } from '../infra/charges.repository';
import { CieloAdapter } from '../infra/cielo.adapter';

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

  async execute(now: Date = new Date()): Promise<{ processed: number; succeeded: number; failed: number }> {
    const dueCharges = await this.chargesRepository.findDueCieloRecurringCharges(now);

    let succeeded = 0;
    let failed = 0;

    for (const charge of dueCharges) {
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

    return { processed: dueCharges.length, succeeded, failed };
  }
}
