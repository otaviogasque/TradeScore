import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { createHash } from 'crypto';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { RenegotiationEventsService } from '../../../shared/events/renegotiation-events.service';
import {
  InvalidOperationException,
  ResourceConflictException,
  ResourceNotFoundException,
} from '../../../shared/exceptions/app.exceptions';
import { assertNegotiationAcceptsCharges } from '../domain/negotiation-charge-plan-rules';
import { PAYMENT_GATEWAY_ADAPTER, PaymentGatewayAdapter } from '../domain/payment-gateway.adapter';
import {
  ADVANCE_DISCOUNT_PERCENT,
  AdvanceCandidate,
  AdvanceQuote,
  advanceMetadataOf,
  advanceSettlementOf,
  chargeShareBrl,
  isAdvanceable,
  isOpenCharge,
  quoteAdvance,
  recoveredBrlOf,
  selectLastCharges,
} from '../domain/negotiation-advance';
import { ChargesRepository } from '../infra/charges.repository';
import { CieloAdapter } from '../infra/cielo.adapter';
import { CreatePixChargeUseCase } from './create-pix-charge.use-case';
import { CreateBoletoChargeUseCase } from './create-boleto-charge.use-case';

export type AdvanceMethod = 'PIX' | 'BOLETO';

export interface AdvancePreview {
  discountPercent: number;
  /** Quantas parcelas dá para adiantar agora (o máximo do campo na tela). */
  maxInstallments: number;
  remainingBalance: number | null;
  /** Adiantamento já gerado e ainda não pago: trava um novo até pagar ou cancelar. */
  pendingAdvance: { chargeId: string; amount: number; dueDate: Date } | null;
  /** As N últimas parcelas que entrariam (vazio sem `installments`). */
  charges: Array<{ id: string; method: string; gateway: string; dueDate: Date; amountBrl: number }>;
  quote: AdvanceQuote | null;
}

type ChargeWithPayment = Awaited<ReturnType<ChargesRepository['findAllByNegotiationIdWithPayment']>>[number];

/**
 * Adiantamento de parcelas de uma negociação (regra em
 * billing/domain/negotiation-advance.ts).
 *
 * Gera UMA cobrança (PIX ou boleto Asaas) com o valor de face das N últimas
 * parcelas pendentes menos ADVANCE_DISCOUNT_PERCENT. Nada é cancelado na
 * geração: só quando essa cobrança é confirmada (ChargesRepository.settleAdvanceTx,
 * na transação da confirmação). Depois do commit, este serviço cancela no
 * gateway os boletos/cobranças cobertos — best-effort, como a liberação dos
 * boletos futuros: falha fica no log com o id para cancelar à mão.
 */
@Injectable()
export class NegotiationAdvanceService implements OnModuleInit {
  private readonly logger = new Logger(NegotiationAdvanceService.name);

  constructor(
    private readonly negotiationsRepository: NegotiationsRepository,
    private readonly chargesRepository: ChargesRepository,
    private readonly createPixCharge: CreatePixChargeUseCase,
    private readonly createBoletoCharge: CreateBoletoChargeUseCase,
    @Inject(PAYMENT_GATEWAY_ADAPTER)
    private readonly gateway: PaymentGatewayAdapter,
    private readonly cielo: CieloAdapter,
    private readonly events: RenegotiationEventsService,
  ) {}

  onModuleInit(): void {
    this.events.onChargeConfirmed((chargeId) => this.cancelCoveredInGateway(chargeId));
  }

  async preview(negotiationId: string, installments?: number, now = new Date()): Promise<AdvancePreview> {
    const negotiation = await this.negotiationsRepository.findById(negotiationId);
    if (!negotiation) throw new ResourceNotFoundException('Negociação', negotiationId);

    const charges = await this.chargesRepository.findAllByNegotiationIdWithPayment(negotiationId);
    const candidates = advanceCandidates(charges, now);
    const selected = installments && installments > 0 ? selectLastCharges(candidates, installments) : [];
    const pending = charges.find((c) => advanceMetadataOf(c) && isOpenCharge(c.status));

    return {
      discountPercent: ADVANCE_DISCOUNT_PERCENT,
      maxInstallments: candidates.length,
      remainingBalance: negotiation.remainingBalance != null ? Number(negotiation.remainingBalance) : null,
      pendingAdvance: pending ? { chargeId: pending.id, amount: Number(pending.amount), dueDate: pending.dueDate } : null,
      charges: selected
        .sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime())
        .map((c) => ({ id: c.id, method: c.method, gateway: c.gateway, dueDate: c.dueDate, amountBrl: c.shareBrl })),
      quote: selected.length > 0 ? quoteAdvance(selected) : null,
    };
  }

  async create(
    negotiationId: string,
    input: { installments: number; method: AdvanceMethod; dueDate: string },
    now = new Date(),
  ) {
    const negotiation = await this.negotiationsRepository.findById(negotiationId);
    if (!negotiation) throw new ResourceNotFoundException('Negociação', negotiationId);
    assertNegotiationAcceptsCharges(negotiation);

    const charges = await this.chargesRepository.findAllByNegotiationIdWithPayment(negotiationId);
    const pending = charges.find((c) => advanceMetadataOf(c) && isOpenCharge(c.status));
    if (pending) {
      throw new ResourceConflictException(
        `Já existe um adiantamento aguardando pagamento (cobrança #${pending.id.slice(0, 8)}). Cancele-o ou espere o pagamento antes de gerar outro.`,
      );
    }

    const candidates = advanceCandidates(charges, now);
    if (candidates.length === 0) {
      throw new InvalidOperationException('Esta negociação não tem parcelas pendentes a vencer que possam ser adiantadas.');
    }
    if (!Number.isInteger(input.installments) || input.installments < 1 || input.installments > candidates.length) {
      throw new InvalidOperationException(`Escolha de 1 a ${candidates.length} parcela(s) para adiantar.`);
    }

    const selected = selectLastCharges(candidates, input.installments);
    const dueDate = new Date(input.dueDate);
    const firstCovered = selected.reduce((min, c) => (c.dueDate < min ? c.dueDate : min), selected[0].dueDate);
    const startOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    if (Number.isNaN(dueDate.getTime()) || dueDate < startOfToday) {
      throw new InvalidOperationException('O vencimento do adiantamento não pode ser no passado.');
    }
    if (dueDate >= firstCovered) {
      throw new InvalidOperationException(
        `O vencimento do adiantamento tem de ser antes da primeira parcela adiantada (${firstCovered.toISOString().slice(0, 10)}).`,
      );
    }

    const quote = quoteAdvance(selected);
    const chargeIds = selected.map((c) => c.id);
    const extraMetadata = {
      advance: {
        chargeIds,
        faceValueBrl: quote.faceValueBrl,
        discountBrl: quote.discountBrl,
        discountPercent: quote.discountPercent,
      },
    };
    const idempotencySuffix = `advance:${createHash('sha256').update([...chargeIds].sort().join(',')).digest('hex').slice(0, 16)}`;
    const dto = {
      negotiationId,
      amount: quote.amountBrl,
      dueDate: input.dueDate,
      description: `Adiantamento de ${selected.length} parcela(s) com ${quote.discountPercent}% de desconto`,
    };

    return input.method === 'BOLETO'
      ? this.createBoletoCharge.execute(dto, { idempotencySuffix, extraMetadata })
      : this.createPixCharge.execute(dto, { idempotencySuffix, extraMetadata });
  }

  private async cancelCoveredInGateway(chargeId: string): Promise<void> {
    const advanceCharge = await this.chargesRepository.findById(chargeId);
    const settlement = advanceCharge ? advanceSettlementOf(advanceCharge) : null;
    if (!settlement) return;

    for (const coveredId of settlement.cancelledChargeIds) {
      const covered = await this.chargesRepository.findById(coveredId);
      if (!covered?.externalChargeId) continue;
      try {
        if (covered.gateway === 'ASAAS') await this.gateway.cancelCharge(covered.externalChargeId);
        else if (covered.gateway === 'CIELO') await this.cielo.cancelCharge(covered.externalChargeId);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        this.logger.error(
          `Adiantamento ${chargeId}: a cobrança ${coveredId} foi cancelada aqui mas não no gateway ${covered.gateway} (${message}). Cancele no painel do gateway.`,
        );
      }
    }
  }
}

/**
 * Cobranças que podem entrar no adiantamento, já com a fatia em R$. Fica de fora
 * todo Payment parcelado que teve parcela confirmada antes da baixa por parcela:
 * ali a 1ª parcela paga já abateu o Payment inteiro do saldo, e adiantar o resto
 * amortizaria duas vezes.
 */
function advanceCandidates(charges: ChargeWithPayment[], now: Date): Array<ChargeWithPayment & AdvanceCandidate> {
  const byPayment = new Map<string, ChargeWithPayment[]>();
  for (const c of charges) byPayment.set(c.paymentId, [...(byPayment.get(c.paymentId) ?? []), c]);
  const legacyPayments = new Set(
    [...byPayment.entries()]
      .filter(([, list]) => list.length > 1 && list.some((c) => c.status === 'CONFIRMED' && recoveredBrlOf(c) === null))
      .map(([paymentId]) => paymentId),
  );

  return charges
    .filter((c) => !legacyPayments.has(c.paymentId))
    .map((c) => ({
      ...c,
      isDownPayment: Boolean(c.chargePlan?.isDownPayment),
      shareBrl: chargeShareBrl(c, c.payment),
    }))
    .filter((c) => isAdvanceable(c, now));
}
