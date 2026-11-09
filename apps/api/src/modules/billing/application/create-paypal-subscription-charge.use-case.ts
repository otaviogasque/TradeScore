import { Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'crypto';
import { Prisma } from '@prisma/client';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { assertCustomerNotBlacklisted } from '../../customers/domain/blacklist-rules';
import { assertDiscountApproved } from '../../negotiations/domain/negotiation-rules';
import { ChargesRepository } from '../infra/charges.repository';
import { PaymentsRepository } from '../infra/payments.repository';
import { PaypalSubscriptionsAdapter } from '../infra/paypal-subscriptions.adapter';
import { PaypalCurrency } from '../infra/paypal-orders.adapter';
import { generateCheckoutLinkToken } from '../domain/checkout-link-token';
import { mapPaypalErrorToHttpException } from '../../../infra/paypal/paypal-errors';
import { gatewayEnv } from '../../../shared/utils/gateway-env';

interface CreatePaypalSubscriptionChargeInput {
  negotiationId: string;
  totalValue: number;
  currency?: PaypalCurrency;
  /** Equivalente em R$ de totalValue quando currency != BRL. */
  totalValueBrl?: number;
  installments: number;
  firstDueDate: string;
  negotiationChargePlanId: string;
  // Ver CreatePixChargeUseCase.execute (itens idênticos na mesma negociação).
  repeatIndex?: number;
}

// Cartão via PayPal parcelado (Subscriptions API) — diferente de installments do
// Asaas (N cobranças já resolvidas de uma vez): aqui o cliente aprova UMA assinatura
// e o PayPal cobra sozinho todo mês, por N ciclos. Pré-cria as N Charges (mesmo
// padrão de generateInstallmentCharges do Asaas — uma por vencimento mensal), porque
// a PRIMEIRA precisa existir antes de criar a assinatura (o return_url da aprovação
// referencia essa Charge). O webhook (CapturePaypalWebhookUseCase) é quem resolve
// cada parcela conforme o PayPal avisa que o ciclo daquele mês foi pago.
@Injectable()
export class CreatePaypalSubscriptionChargeUseCase {
  constructor(
    private readonly negotiationsRepository: NegotiationsRepository,
    private readonly chargesRepository: ChargesRepository,
    private readonly paymentsRepository: PaymentsRepository,
    private readonly paypalSubscriptions: PaypalSubscriptionsAdapter,
  ) {}

  async execute(input: CreatePaypalSubscriptionChargeInput) {
    const negotiation = await this.negotiationsRepository.findById(input.negotiationId);
    if (!negotiation) {
      throw new NotFoundException(`Negociação com ID ${input.negotiationId} não encontrada`);
    }
    assertDiscountApproved(negotiation);
    assertCustomerNotBlacklisted(negotiation.customer, 'emitir cobrança');

    const installmentAmount = Math.round((input.totalValue / input.installments) * 100) / 100;
    const externalReference = createHash('sha256')
      .update(`${input.negotiationId}:PAYPAL_SUBSCRIPTION:${input.totalValue}:${input.installments}:${input.firstDueDate}${input.repeatIndex ? `:${input.repeatIndex}` : ''}`)
      .digest('hex');

    // O hash já era enviado ao PayPal como externalReference, mas nunca era
    // gravado/checado como idempotencyKey local — um duplo clique em "Gerar
    // Links de Pagamento" criava uma segunda assinatura real, cobrando o
    // cliente duas vezes por mês. Reaproveita o mesmo hash como idempotencyKey.
    const existingCharges = await this.chargesRepository.findAllActiveByBatchKey(externalReference);
    if (existingCharges.length > 0) return { charges: existingCharges };

    // Usa getUTC*/Date.UTC, não getMonth/setMonth (baseados no fuso LOCAL do
    // processo) — misturar os dois faria a data de vencimento variar um dia pra
    // mais ou pra menos dependendo do fuso do servidor, um bug real e sutil.
    const firstDueDate = new Date(input.firstDueDate);
    const chargesInput = Array.from({ length: input.installments }, (_, i) => {
      const dueDate = new Date(Date.UTC(
        firstDueDate.getUTCFullYear(),
        firstDueDate.getUTCMonth() + i,
        firstDueDate.getUTCDate(),
      ));
      return {
        method: 'CREDIT_CARD' as const,
        amount: installmentAmount,
        dueDate,
        gateway: 'PAYPAL' as const,
        metadata: { cycleIndex: i + 1, totalCycles: input.installments } as Prisma.InputJsonValue,
        negotiationChargePlanId: input.negotiationChargePlanId,
        // Único por Charge (índice do ciclo) — permite unique de verdade no
        // banco (ver migração) sem colidir entre os N ciclos do mesmo lote.
        idempotencyKey: `${externalReference}:${i}`,
      };
    });

    const { charges } = await this.paymentsRepository.createWithCharges({
      customerId: negotiation.customerId,
      negotiationId: negotiation.id,
      totalAmount: input.totalValue,
      currency: input.currency,
      totalAmountBrl: input.totalValueBrl,
      gateway: 'PAYPAL',
      charges: chargesInput,
    });

    const { token } = generateCheckoutLinkToken(charges[0].id);
    const baseUrl = gatewayEnv('checkout', 'CHECKOUT_PUBLIC_URL') ?? 'http://localhost:3002';

    let result;
    try {
      result = await this.paypalSubscriptions.createSubscription({
        installmentAmount,
        currency: input.currency,
        totalCycles: input.installments,
        externalReference,
        description: `Negociação ${negotiation.id}`,
        returnUrl: `${baseUrl}/charge/${charges[0].id}/paypal-subscription-return?t=${token}`,
        cancelUrl: `${baseUrl}/charge/${charges[0].id}?token=${token}`,
      });
    } catch (error) {
      // As N Charges já existem (a primeira precisava existir pro return_url) — se o
      // PayPal falhar aqui, nenhuma delas pode ficar PENDING pra sempre sem assinatura.
      await Promise.all(
        charges.map((charge) =>
          this.chargesRepository.applyStatusFromGateway(
            charge.id,
            'FAILED',
            { error: String(error) } as Prisma.InputJsonValue,
          ),
        ),
      );
      throw mapPaypalErrorToHttpException(error);
    }

    const firstCharge = await this.chargesRepository.linkSubscriptionCharges(
      charges.map((charge) => charge.id),
      { subscriptionId: result.subscriptionId, checkoutUrl: result.checkoutUrl },
    );

    return { charges: [firstCharge, ...charges.slice(1)] };
  }
}
