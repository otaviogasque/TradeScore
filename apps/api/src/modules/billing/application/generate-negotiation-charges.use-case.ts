import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'crypto';
import { ChargeMethod, PaymentGateway, Prisma } from '@prisma/client';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { assertDiscountApproved } from '../../negotiations/domain/negotiation-rules';
import { assertCustomerNotBlacklisted } from '../../customers/domain/blacklist-rules';
import {
  assertChargesMatchProposedAmount,
  assertNegotiationAcceptsCharges,
  assertNoGeneratedPlan,
} from '../domain/negotiation-charge-plan-rules';
import { NegotiationChargePlansRepository } from '../infra/negotiation-charge-plans.repository';
import { ChargesRepository } from '../infra/charges.repository';
import { PaymentsRepository } from '../infra/payments.repository';
import { CreatePixChargeUseCase } from './create-pix-charge.use-case';
import { CreateBoletoChargeUseCase } from './create-boleto-charge.use-case';
import { CreateCardChargeUseCase } from './create-card-charge.use-case';
import { CreatePendingCieloCardChargeUseCase } from './create-pending-cielo-card-charge.use-case';
import { CreateCieloRecurringChargeUseCase } from './create-cielo-recurring-charge.use-case';
import { CreatePaypalOrderChargeUseCase } from './create-paypal-order-charge.use-case';
import { CreatePaypalSubscriptionChargeUseCase } from './create-paypal-subscription-charge.use-case';
import { PaypalCurrency } from '../infra/paypal-orders.adapter';
import { FxRatesAdapter } from '../infra/fx-rates.adapter';
import {
  PAYMENT_GATEWAY_ADAPTER,
  PaymentGatewayAdapter,
} from '../domain/payment-gateway.adapter';
import { mapAsaasErrorToHttpException } from '../../../infra/asaas/asaas-errors';

const GATEWAY_SUPPORTED_METHODS: ChargeMethod[] = ['PIX', 'BOLETO', 'CREDIT_CARD'];

interface NegotiationChargePlanItemInput {
  method: ChargeMethod;
  totalValue: number;
  installments: number;
  firstDueDate: string;
  gateway?: PaymentGateway;
  // Só relevante quando method=CREDIT_CARD + gateway=CIELO — decide entre parcelado
  // (uma transação, a Cielo/bandeira divide em installments vezes) e recorrente (N
  // cobranças reais, uma por ciclo mensal, cobradas automaticamente via token —
  // ver CreateCieloRecurringChargeUseCase). Ignorado por qualquer outra combinação.
  recurring?: boolean;
  // Só relevante quando method=CREDIT_CARD + gateway=CIELO + recurring=true — decide
  // entre recorrente automático (ausente/false — cartão tokenizado no 1º ciclo,
  // cobrado sozinho pelo scheduler) e recorrente manual (true — mesmas N cobranças
  // mensais, mas sem link/tokenização; cada ciclo exige comprovante validado e
  // confirmação manual do operador, como o gateway=MANUAL — ver
  // generateCieloRecurringCharge/ConfirmManualChargeUseCase). Ignorado nas demais
  // combinações.
  manual?: boolean;
  // Só relevante quando method=CREDIT_CARD + gateway=PAYPAL — ausente preserva o
  // comportamento atual (BRL). Ignorado por qualquer outra combinação.
  currency?: PaypalCurrency;
}

@Injectable()
export class GenerateNegotiationChargesUseCase {
  constructor(
    private readonly negotiationsRepository: NegotiationsRepository,
    private readonly negotiationChargePlansRepository: NegotiationChargePlansRepository,
    private readonly chargesRepository: ChargesRepository,
    private readonly paymentsRepository: PaymentsRepository,
    private readonly createPixChargeUseCase: CreatePixChargeUseCase,
    private readonly createBoletoChargeUseCase: CreateBoletoChargeUseCase,
    private readonly createCardChargeUseCase: CreateCardChargeUseCase,
    private readonly createPendingCieloCardChargeUseCase: CreatePendingCieloCardChargeUseCase,
    private readonly createCieloRecurringChargeUseCase: CreateCieloRecurringChargeUseCase,
    private readonly createPaypalOrderChargeUseCase: CreatePaypalOrderChargeUseCase,
    private readonly createPaypalSubscriptionChargeUseCase: CreatePaypalSubscriptionChargeUseCase,
    @Inject(PAYMENT_GATEWAY_ADAPTER)
    private readonly gateway: PaymentGatewayAdapter,
    private readonly fxRates: FxRatesAdapter,
  ) {}

  async execute(negotiationId: string, items: NegotiationChargePlanItemInput[]) {
    const negotiation = await this.negotiationsRepository.findById(negotiationId);
    if (!negotiation) {
      throw new NotFoundException(`Negociação com ID ${negotiationId} não encontrada`);
    }
    assertDiscountApproved(negotiation);
    // Antes do laço, de propósito: barrar aqui evita emitir metade dos itens do
    // plano e falhar no meio, deixando cobrança órfã para um cliente bloqueado.
    assertCustomerNotBlacklisted((negotiation as any).customer, 'gerar cobranças');
    // Mesmo motivo: tudo o que recusa o pedido inteiro vem antes do primeiro
    // gateway. Ver negotiation-charge-plan-rules.ts.
    assertNegotiationAcceptsCharges(negotiation as any);
    // Cotação só quando há item em moeda estrangeira — o caso comum (tudo em
    // reais) não paga uma chamada externa.
    const temMoedaEstrangeira = items.some((i) => i.currency && i.currency !== 'BRL');
    const rates = temMoedaEstrangeira ? await this.fxRates.getRates() : null;
    assertChargesMatchProposedAmount((negotiation as any).proposedAmount, items, rates);
    assertNoGeneratedPlan(await this.negotiationChargePlansRepository.findAllByNegotiationId(negotiationId));

    const results = [];

    for (const item of items) {
      const plan = await this.negotiationChargePlansRepository.create({
        negotiationId,
        method: item.method,
        totalValue: item.totalValue,
        installments: item.installments,
        firstDueDate: new Date(item.firstDueDate),
      });

      const isCieloCard = item.method === 'CREDIT_CARD' && item.gateway === 'CIELO';
      const isPaypalCard = item.method === 'CREDIT_CARD' && item.gateway === 'PAYPAL';
      const isManual = item.gateway === 'MANUAL';

      if (!isManual && !isCieloCard && !isPaypalCard && !GATEWAY_SUPPORTED_METHODS.includes(item.method)) {
        const skipped = await this.negotiationChargePlansRepository.updateStatus(plan.id, 'SKIPPED');
        results.push({ plan: skipped, charges: [] });
        continue;
      }

      try {
        if (isManual) {
          results.push(await this.generateManualCharge(negotiation, item, plan.id));
        } else if (isCieloCard && item.recurring) {
          results.push(await this.generateCieloRecurringCharge(negotiation, item, plan.id));
        } else if (isCieloCard) {
          results.push(await this.generatePendingCieloCharge(negotiationId, item, plan.id));
        } else if (isPaypalCard && item.installments > 1) {
          results.push(await this.generatePaypalSubscriptionCharge(negotiationId, item, plan.id));
        } else if (isPaypalCard) {
          results.push(await this.generatePaypalOrderCharge(negotiationId, item, plan.id));
        } else if (item.method === 'PIX' || item.installments <= 1) {
          results.push(await this.generateSingleCharge(negotiationId, item, plan.id));
        } else {
          results.push(await this.generateInstallmentCharges(negotiation, item, plan.id));
        }
      } catch (error) {
        const failed = await this.negotiationChargePlansRepository.updateStatus(plan.id, 'FAILED');
        results.push({ plan: failed, charges: [], error: mapAsaasErrorToHttpException(error).message });
      }
    }

    return results;
  }

  // Forma de pagamento "manual" no catálogo (ou método sem gateway automático,
  // como transferência bancária/outro) — nenhuma chamada externa acontece, mas a
  // Charge é criada de verdade (gateway=MANUAL, status PENDING) pra não desaparecer
  // depois da tela de negociação. Confirmação (ConfirmManualChargeUseCase) exige
  // comprovante validado (módulo receipts) e é feita manualmente pelo backoffice.
  private async generateManualCharge(
    negotiation: { id: string; customerId: string },
    item: NegotiationChargePlanItemInput,
    planId: string,
  ) {
    // Sem idempotencyKey, um duplo clique em "Gerar Links de Pagamento" criava
    // Payment/Charges MANUAL duplicados a cada chamada (diferente de PIX/Boleto/
    // Cartão, que já checavam antes de criar) — mesmo padrão usado em
    // CreatePixChargeUseCase, adaptado pro lote de N parcelas.
    const batchKey = createHash('sha256')
      .update(`${negotiation.id}:MANUAL:${item.method}:${item.totalValue}:${item.installments}:${item.firstDueDate}`)
      .digest('hex');

    const existingCharges = await this.chargesRepository.findAllActiveByBatchKey(batchKey);
    if (existingCharges.length > 0) {
      const generated = await this.negotiationChargePlansRepository.updateStatus(planId, 'GENERATED');
      return { plan: generated, charges: existingCharges };
    }

    const installmentAmount = Math.round((item.totalValue / item.installments) * 100) / 100;
    const firstDueDate = new Date(item.firstDueDate);
    const chargesInput = Array.from({ length: item.installments }, (_, i) => {
      const dueDate = new Date(Date.UTC(
        firstDueDate.getUTCFullYear(),
        firstDueDate.getUTCMonth() + i,
        firstDueDate.getUTCDate(),
      ));
      return {
        method: item.method,
        amount: installmentAmount,
        dueDate,
        gateway: 'MANUAL' as const,
        negotiationChargePlanId: planId,
        // Único por Charge (índice do ciclo) — permite unique de verdade no
        // banco (ver migração) sem colidir entre as N parcelas do mesmo lote.
        idempotencyKey: `${batchKey}:${i}`,
      };
    });

    const { charges } = await this.paymentsRepository.createWithCharges({
      customerId: negotiation.customerId,
      negotiationId: negotiation.id,
      totalAmount: item.totalValue,
      gateway: 'MANUAL',
      charges: chargesInput,
    });

    const generated = await this.negotiationChargePlansRepository.updateStatus(planId, 'GENERATED');
    return { plan: generated, charges };
  }

  private async generatePendingCieloCharge(
    negotiationId: string,
    item: NegotiationChargePlanItemInput,
    planId: string,
  ) {
    const charge = await this.createPendingCieloCardChargeUseCase.execute({
      negotiationId,
      amount: item.totalValue,
      installments: item.installments,
    });

    await this.chargesRepository.linkToPlan(charge.id, planId);
    const generated = await this.negotiationChargePlansRepository.updateStatus(planId, 'GENERATED');
    return { plan: generated, charges: [charge] };
  }

  // Cartão via Cielo recorrente (N cobranças reais, um por ciclo mensal — ver
  // CreateCieloRecurringChargeUseCase). Diferente de generatePendingCieloCharge
  // (parcelado, uma única Charge): aqui não faz linkToPlan porque as N Charges já
  // nascem vinculadas ao plano na criação, mesmo padrão do PayPal Subscriptions.
  // item.manual decide automático (token + scheduler) vs. manual (comprovante +
  // confirmação do operador, gateway continua CIELO).
  private async generateCieloRecurringCharge(
    negotiation: { id: string; customerId: string },
    item: NegotiationChargePlanItemInput,
    planId: string,
  ) {
    const { charges } = await this.createCieloRecurringChargeUseCase.execute({
      negotiationId: negotiation.id,
      totalValue: item.totalValue,
      installments: item.installments,
      firstDueDate: item.firstDueDate,
      negotiationChargePlanId: planId,
      manual: item.manual,
    });

    const generated = await this.negotiationChargePlansRepository.updateStatus(planId, 'GENERATED');
    return { plan: generated, charges };
  }

  private async generatePaypalOrderCharge(
    negotiationId: string,
    item: NegotiationChargePlanItemInput,
    planId: string,
  ) {
    const charge = await this.createPaypalOrderChargeUseCase.execute({
      negotiationId,
      amount: item.totalValue,
      currency: item.currency,
      dueDate: item.firstDueDate,
    });

    await this.chargesRepository.linkToPlan(charge.id, planId);
    const generated = await this.negotiationChargePlansRepository.updateStatus(planId, 'GENERATED');
    return { plan: generated, charges: [charge] };
  }

  private async generatePaypalSubscriptionCharge(
    negotiationId: string,
    item: NegotiationChargePlanItemInput,
    planId: string,
  ) {
    // As charges já nascem vinculadas ao plano (negotiationChargePlanId vai direto
    // na criação, mesmo padrão do parcelamento Asaas) — não precisa de linkToPlan.
    const { charges } = await this.createPaypalSubscriptionChargeUseCase.execute({
      negotiationId,
      totalValue: item.totalValue,
      currency: item.currency,
      installments: item.installments,
      firstDueDate: item.firstDueDate,
      negotiationChargePlanId: planId,
    });

    const generated = await this.negotiationChargePlansRepository.updateStatus(planId, 'GENERATED');
    return { plan: generated, charges };
  }

  private async generateSingleCharge(
    negotiationId: string,
    item: NegotiationChargePlanItemInput,
    planId: string,
  ) {
    const dto = { negotiationId, amount: item.totalValue, dueDate: item.firstDueDate };
    const charge =
      item.method === 'PIX'
        ? await this.createPixChargeUseCase.execute(dto)
        : item.method === 'BOLETO'
          ? await this.createBoletoChargeUseCase.execute(dto)
          : await this.createCardChargeUseCase.execute(dto);

    await this.chargesRepository.linkToPlan(charge.id, planId);
    const generated = await this.negotiationChargePlansRepository.updateStatus(planId, 'GENERATED');
    return { plan: generated, charges: [charge] };
  }

  private async generateInstallmentCharges(
    negotiation: {
      id: string;
      customerId: string;
      customer: { id: string; name: string; cpfCnpj: string | null; email: string | null; phone: string | null };
    },
    item: NegotiationChargePlanItemInput,
    planId: string,
  ) {
    const installmentAmount = Math.round((item.totalValue / item.installments) * 100) / 100;
    const gatewayInput = {
      customer: {
        id: negotiation.customer.id,
        name: negotiation.customer.name,
        cpfCnpj: negotiation.customer.cpfCnpj,
        email: negotiation.customer.email,
        phone: negotiation.customer.phone,
      },
      amount: installmentAmount,
      dueDate: item.firstDueDate,
      externalReference: createHash('sha256')
        .update(`${negotiation.customerId}:${item.method}:${item.totalValue}:${item.installments}:${item.firstDueDate}`)
        .digest('hex'),
    };

    const gatewayResults =
      item.method === 'BOLETO'
        ? await this.gateway.createBoletoInstallmentCharges(gatewayInput, item.installments)
        : await this.gateway.createCardInstallmentCharges(gatewayInput, item.installments);

    const { charges } = await this.paymentsRepository.createWithCharges({
      customerId: negotiation.customerId,
      negotiationId: negotiation.id,
      totalAmount: item.totalValue,
      gateway: 'ASAAS',
      charges: gatewayResults.map((result) => ({
        method: item.method,
        amount: installmentAmount,
        dueDate: result.dueDate ? new Date(result.dueDate) : new Date(item.firstDueDate),
        gateway: 'ASAAS' as const,
        externalChargeId: result.externalChargeId,
        boletoUrl: result.boletoUrl,
        checkoutUrl: result.checkoutUrl,
        metadata: result.metadata as Prisma.InputJsonValue,
        negotiationChargePlanId: planId,
      })),
    });

    const generated = await this.negotiationChargePlansRepository.updateStatus(planId, 'GENERATED');
    return { plan: generated, charges };
  }
}
