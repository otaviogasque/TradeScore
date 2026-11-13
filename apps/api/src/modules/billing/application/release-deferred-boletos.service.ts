import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { RenegotiationEventsService } from '../../../shared/events/renegotiation-events.service';
import { boletoReleaseBlocker } from '../../negotiations/domain/renegotiation-flow';
import { assertDiscountApproved } from '../../negotiations/domain/negotiation-rules';
import { assertCustomerNotBlacklisted } from '../../customers/domain/blacklist-rules';
import { ResourceNotFoundException } from '../../../shared/exceptions/app.exceptions';
import { assertNegotiationAcceptsCharges } from '../domain/negotiation-charge-plan-rules';
import { NegotiationChargePlansRepository } from '../infra/negotiation-charge-plans.repository';
import { ReceiptsRepository } from '../../receipts/infra/receipts.repository';
import { GenerateNegotiationChargesUseCase } from './generate-negotiation-charges.use-case';

export interface ReleaseDeferredBoletosResult {
  // Por que não liberou (entrada não paga, termo pendente, desconto pendente,
  // blacklist...). null quando a liberação rodou.
  blocker: string | null;
  results: Array<{ plan: any; charges: any[]; error?: string }>;
}

/**
 * Lançamento da renegociação: gera no gateway os boletos futuros que ficaram
 * AWAITING_RELEASE (ver renegotiation-flow.ts), excluindo a entrada.
 *
 * Roda sozinho em três momentos — termo marcado OK, cobrança de entrada
 * confirmada e comprovante da negociação validado — e pelo botão "Gerar boletos futuros" da tela de cobranças, que
 * serve de nova tentativa se o automático falhou ou foi barrado.
 */
@Injectable()
export class ReleaseDeferredBoletosService implements OnModuleInit {
  private readonly logger = new Logger(ReleaseDeferredBoletosService.name);

  constructor(
    private readonly negotiationsRepository: NegotiationsRepository,
    private readonly plansRepository: NegotiationChargePlansRepository,
    private readonly generateCharges: GenerateNegotiationChargesUseCase,
    private readonly events: RenegotiationEventsService,
    private readonly receiptsRepository: ReceiptsRepository,
  ) {}

  onModuleInit(): void {
    this.events.onTermConfirmed((negotiationId) => this.releaseAndLog(negotiationId, 'termo OK'));
    this.events.onChargeConfirmed(async (chargeId) => {
      const downPayment = await this.plansRepository.findDownPaymentPlanByChargeId(chargeId);
      if (downPayment) await this.releaseAndLog(downPayment.negotiationId, 'entrada confirmada');
    });
    this.events.onReceiptValidated((negotiationId) => this.releaseAndLog(negotiationId, 'comprovante validado'));
  }

  async release(negotiationId: string): Promise<ReleaseDeferredBoletosResult> {
    const negotiation = await this.negotiationsRepository.findById(negotiationId);
    if (!negotiation) throw new ResourceNotFoundException('Negociação', negotiationId);

    const plans = await this.plansRepository.findAllByNegotiationIdWithCharges(negotiationId);
    const awaiting = plans.filter((p) => p.status === 'AWAITING_RELEASE');
    if (awaiting.length === 0) {
      return { blocker: 'Esta negociação não tem boletos futuros aguardando geração.', results: [] };
    }

    const validatedReceipts = await this.receiptsRepository.countValidatedByNegotiation(negotiationId);
    const blocker = boletoReleaseBlocker(negotiation, plans, validatedReceipts) ?? this.chargeBlocker(negotiation);
    if (blocker) return { blocker, results: [] };

    const results: ReleaseDeferredBoletosResult['results'] = [];
    for (const plan of awaiting) {
      if (!(await this.plansRepository.claimAwaitingRelease(plan.id))) continue;
      results.push(await this.generateCharges.generateDeferredBoleto(negotiation as any, plan, repeatIndexOf(plan, plans)));
    }
    return { blocker: null, results };
  }

  // As mesmas recusas da geração normal, devolvidas como motivo em vez de erro:
  // na liberação automática não há quem receba a exceção.
  private chargeBlocker(negotiation: any): string | null {
    try {
      assertNegotiationAcceptsCharges(negotiation);
      assertDiscountApproved(negotiation);
      assertCustomerNotBlacklisted(negotiation.customer, 'gerar os boletos futuros');
      return null;
    } catch (err) {
      return err instanceof Error ? err.message : String(err);
    }
  }

  private async releaseAndLog(negotiationId: string, origem: string): Promise<void> {
    const { blocker, results } = await this.release(negotiationId);
    if (blocker) {
      this.logger.log(`Boletos futuros da negociação ${negotiationId} não liberados (${origem}): ${blocker}`);
      return;
    }
    const falhas = results.filter((r) => r.error);
    this.logger.log(
      `Boletos futuros da negociação ${negotiationId} liberados (${origem}): ${results.length - falhas.length} ok, ${falhas.length} com falha`,
    );
    for (const f of falhas) this.logger.warn(`Falha ao gerar boleto futuro ${f.plan?.id}: ${f.error}`);
  }
}

/**
 * Posição do plano entre os planos IDÊNTICOS da negociação (mesma forma, valor,
 * parcelas e data), na ordem de criação — é o repeatIndex que o item teve no
 * pedido original (withRepeatIndex), então a chave de idempotência não muda.
 */
function repeatIndexOf(
  plan: { id: string; method: string; totalValue: unknown; installments: number; firstDueDate: Date },
  plans: Array<{ id: string; method: string; totalValue: unknown; installments: number; firstDueDate: Date }>,
): number {
  const same = (p: typeof plan) =>
    p.method === plan.method &&
    Number(p.totalValue) === Number(plan.totalValue) &&
    p.installments === plan.installments &&
    p.firstDueDate.getTime() === plan.firstDueDate.getTime();
  return plans.filter(same).findIndex((p) => p.id === plan.id);
}
