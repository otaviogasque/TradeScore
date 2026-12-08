import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ChargeStatus } from '@prisma/client';
import { RenegotiationEventsService } from '../../../shared/events/renegotiation-events.service';
import { ChargesRepository } from '../infra/charges.repository';
import { CancelChargeUseCase } from './cancel-charge.use-case';

// Cobrança que o aluno ainda poderia pagar. FAILED/EXPIRED já não cobram nada.
const OPEN_CHARGE_STATUSES: ChargeStatus[] = ['PENDING', 'PROCESSING'];

export interface CancelOpenChargesResult {
  cancelled: number;
  failed: Array<{ chargeId: string; error: string }>;
}

/**
 * Negociação aprovada manualmente = dívida dada como quitada com comprovante
 * validado (o aluno pagou por fora). Até 28/11/2026 as cobranças que ainda
 * estavam em aberto continuavam valendo — o boleto da Asaas, o link do PayPal —
 * e o aluno podia pagar de novo. Agora elas são canceladas, pelo mesmo
 * CancelChargeUseCase do botão "Cancelar" (que cancela no gateway: Asaas,
 * Cielo, assinatura PayPal).
 *
 * Cobrança CONFIRMED nunca é tocada. Falha numa cobrança não impede as outras
 * nem desfaz a aprovação: fica no log e a cobrança segue com o botão de
 * cancelar na tela.
 */
@Injectable()
export class CancelOpenChargesOnSettlementService implements OnModuleInit {
  private readonly logger = new Logger(CancelOpenChargesOnSettlementService.name);

  constructor(
    private readonly chargesRepository: ChargesRepository,
    private readonly cancelCharge: CancelChargeUseCase,
    private readonly events: RenegotiationEventsService,
  ) {}

  onModuleInit(): void {
    this.events.onSettledManually((negotiationId) => this.cancelOpenCharges(negotiationId));
    // Entrada de renegociação parcelada aprovada manualmente: só as cobranças da
    // entrada saem; as parcelas futuras continuam valendo (07/12/2026).
    this.events.onDownPaymentSettledManually((negotiationId) =>
      this.cancelOpenCharges(negotiationId, { onlyDownPayment: true }),
    );
  }

  async cancelOpenCharges(
    negotiationId: string,
    options: { onlyDownPayment?: boolean } = {},
  ): Promise<CancelOpenChargesResult> {
    const charges = await this.chargesRepository.findAllByNegotiationIdWithPayment(negotiationId);
    const abertas = charges.filter(
      (c: { status: ChargeStatus; chargePlan?: { isDownPayment: boolean } | null }) =>
        OPEN_CHARGE_STATUSES.includes(c.status) && (!options.onlyDownPayment || !!c.chargePlan?.isDownPayment),
    );

    const result: CancelOpenChargesResult = { cancelled: 0, failed: [] };
    for (const charge of abertas) {
      try {
        await this.cancelCharge.execute(charge.id);
        result.cancelled++;
      } catch (err) {
        // Cielo recorrente cancela os ciclos seguintes junto com o primeiro:
        // o próximo da lista já pode estar cancelado — não é falha.
        const message = err instanceof Error ? err.message : String(err);
        if (/não pode mais ser cancelada/.test(message)) continue;
        result.failed.push({ chargeId: charge.id, error: message });
      }
    }

    if (result.cancelled || result.failed.length) {
      this.logger.log(
        `Negociação ${negotiationId} aprovada manualmente${options.onlyDownPayment ? ' (entrada)' : ''}: ${result.cancelled} cobrança(s) em aberto cancelada(s), ${result.failed.length} com falha.`,
      );
    }
    for (const f of result.failed) {
      this.logger.warn(`Falha ao cancelar a cobrança ${f.chargeId} da negociação ${negotiationId}: ${f.error}`);
    }
    return result;
  }
}
