import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'crypto';
import { ChargeMethod, PaymentGateway, Prisma } from '@prisma/client';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { assertDiscountApproved, needsInstallmentsApproval } from '../../negotiations/domain/negotiation-rules';
import { NegotiationApprovalService } from '../../negotiations/application/negotiation-approval.service';
import { InvalidOperationException } from '../../../shared/exceptions/app.exceptions';
import { boletoReleaseBlocker, isDeferrableBoleto } from '../../negotiations/domain/renegotiation-flow';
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
  // PayPal: BRL/USD/EUR/GBP. Forma manual internacional também aceita AOA (Bic
  // Angola) — ver assertCurrencyAllowed.
  currency?: PaypalCurrency | 'AOA';
  // Equivalente em R$ de totalValue quando currency != BRL (informado na tela).
  totalValueBrl?: number;
  // Calculado aqui (withRepeatIndex), nunca vindo do cliente.
  repeatIndex?: number;
  // Linha de entrada ("+ Entrada"). Ver renegotiation-flow.ts.
  isDownPayment?: boolean;
}

// A mesma forma pode entrar mais de uma vez na negociação (ex.: dois PIX de
// R$ 500 no mesmo dia — o aluno paga em duas vezes). As chaves de idempotência
// das cobranças são feitas de forma + valor + data, então o segundo item igual
// caía como "clique duplo" e reaproveitava a cobrança do primeiro: o aluno ficava
// com uma cobrança só. repeatIndex numera as repetições (0, 1, 2…) e entra na
// chave a partir da segunda — a primeira mantém a chave de sempre, e reenviar o
// mesmo pedido continua idempotente porque a numeração segue a ordem dos itens.
function withRepeatIndex(items: NegotiationChargePlanItemInput[]): NegotiationChargePlanItemInput[] {
  const seen = new Map<string, number>();
  return items.map((item) => {
    const { repeatIndex: _ignored, ...rest } = item;
    const signature = JSON.stringify([
      rest.method, rest.gateway ?? null, rest.recurring ?? null, rest.manual ?? null,
      rest.currency ?? null, rest.totalValue, rest.installments, rest.firstDueDate,
    ]);
    const repeatIndex = seen.get(signature) ?? 0;
    seen.set(signature, repeatIndex + 1);
    return { ...rest, repeatIndex };
  });
}

function repeatSuffix(item: NegotiationChargePlanItemInput): string {
  return item.repeatIndex ? `:${item.repeatIndex}` : '';
}

// Só passa o índice adiante quando há repetição: o caso comum chama os casos de
// uso exatamente como antes.
function repeatArgs(item: NegotiationChargePlanItemInput): [] | [{ repeatIndex: number }] {
  return item.repeatIndex ? [{ repeatIndex: item.repeatIndex }] : [];
}

// Quem pode ser cobrado em outra moeda: cartão PayPal, e forma manual
// internacional (transferência/outro — Bic Angola, Remessa Online, PayPal manual).
function acceptsCurrency(item: NegotiationChargePlanItemInput): boolean {
  const isPaypalCard = item.method === 'CREDIT_CARD' && item.gateway === 'PAYPAL';
  const isManualInternational = item.gateway === 'MANUAL' && (item.method === 'BANK_TRANSFER' || item.method === 'OTHER');
  return isPaypalCard || isManualInternational;
}

function isForeignItem(item: NegotiationChargePlanItemInput): boolean {
  return acceptsCurrency(item) && !!item.currency && item.currency !== 'BRL';
}

// Recusa moeda onde ela não faz sentido, antes de qualquer cobrança: PayPal não
// aceita kwanza, e PIX/boleto/cartão (Asaas/Cielo) são sempre em reais — sem isso
// o valor convertido seria cobrado como se fosse em R$.
function assertCurrencyAllowed(items: NegotiationChargePlanItemInput[]): void {
  for (const item of items) {
    if (!item.currency || item.currency === 'BRL') continue;
    if (!acceptsCurrency(item)) {
      throw new InvalidOperationException(`Moeda ${item.currency} não é aceita nesta forma de pagamento — use reais.`);
    }
    if (item.gateway === 'PAYPAL' && item.currency === 'AOA') {
      throw new InvalidOperationException('O PayPal não aceita cobrança em kwanza (AOA).');
    }
  }
}

// Equivalente em R$: o informado na tela (já conferido contra a cotação) ou,
// para quem não manda o campo, a conversão pela cotação do servidor.
function brlEquivalent(item: NegotiationChargePlanItemInput, rates: Partial<Record<string, number>> | null): number | undefined {
  if (item.totalValueBrl != null) return item.totalValueBrl;
  const taxa = item.currency ? rates?.[item.currency] : undefined;
  return taxa && taxa > 0 ? Math.round((item.totalValue / taxa) * 100) / 100 : undefined;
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
    private readonly negotiationApprovalService: NegotiationApprovalService,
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
    assertCurrencyAllowed(items);
    // Cotação só quando há item em moeda estrangeira — o caso comum (tudo em
    // reais) não paga uma chamada externa.
    const temMoedaEstrangeira = items.some((i) => i.currency && i.currency !== 'BRL');
    const rates = temMoedaEstrangeira ? await this.fxRates.getRates() : null;
    assertChargesMatchProposedAmount((negotiation as any).proposedAmount, items, rates);
    assertNoGeneratedPlan(await this.negotiationChargePlansRepository.findAllByNegotiationId(negotiationId));
    // Por último entre as recusas: só manda para aprovação um pedido que, fora o
    // parcelamento, seria gerado. Ver needsInstallmentsApproval.
    const totalInstallments = items.reduce((sum, i) => sum + (i.installments ?? 1), 0);
    if (needsInstallmentsApproval(negotiation as any, totalInstallments)) {
      await this.negotiationApprovalService.requestInstallmentsApproval(
        negotiationId,
        totalInstallments,
        (negotiation as any).customer?.name,
      );
      throw new InvalidOperationException(
        `Parcelamento em ${totalInstallments}x exige aprovação da liderança de Cobrança. A negociação foi enviada para aprovação e as cobranças poderão ser geradas depois dela.`,
      );
    }

    // Boletos futuros (os que não são entrada) só vão ao gateway com a entrada
    // paga e o termo de renegociação OK. A entrada deste pedido acabou de ser
    // pedida, então ainda não está paga; sem entrada, só o termo decide — e na
    // quitação com desconto (uma parcela só, sem entrada) nem ele: o boleto da
    // quitação sai na hora. Todos os itens vão junto para essa conferência; a
    // regra da entrada só olha os que são entrada.
    const releaseBlocker = boletoReleaseBlocker(
      negotiation as any,
      items.map((i) => ({ isDownPayment: !!i.isDownPayment, installments: i.installments, status: 'PENDING', charges: [] })),
    );

    // Item em moeda estrangeira (cartão PayPal ou forma manual internacional):
    // grava a moeda e o equivalente em R$ — o informado na tela ou, sem ele,
    // pela cotação já conferida acima. É o equivalente que abate da negociação.
    const itens = withRepeatIndex(items).map((item) => {
      const foreign = isForeignItem(item);
      return {
        item,
        foreign,
        totalValueBrl: foreign ? brlEquivalent(item, rates) : undefined,
        deferred: releaseBlocker !== null && isDeferrableBoleto(item),
      };
    });

    // Todos os planos nascem juntos, com a negociação travada e a regra
    // reconferida lá dentro — a checagem lá em cima é só para recusar cedo (e
    // antes de mandar para aprovação). Ver createClaimingNegotiation (OBS-002).
    const planos = await this.negotiationChargePlansRepository.createClaimingNegotiation(
      negotiationId,
      itens.map(({ item, foreign, totalValueBrl, deferred }) => ({
        negotiationId,
        method: item.method,
        totalValue: item.totalValue,
        installments: item.installments,
        firstDueDate: new Date(item.firstDueDate),
        ...(foreign && { currency: item.currency, totalValueBrl }),
        ...(item.isDownPayment && { isDownPayment: true }),
        ...(deferred && { status: 'AWAITING_RELEASE' as const }),
      })),
      (planosAtuais) => assertNoGeneratedPlan(planosAtuais),
    );

    const results: Array<{ plan: any; charges: any[]; error?: string; deferred?: boolean }> = [];

    for (const [indice, { item, totalValueBrl, deferred }] of itens.entries()) {
      const plan = planos[indice];

      if (deferred) {
        results.push({ plan, charges: [], deferred: true });
        continue;
      }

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
          results.push(await this.generateManualCharge(negotiation, { ...item, totalValueBrl }, plan.id));
        } else if (isCieloCard && item.recurring) {
          results.push(await this.generateCieloRecurringCharge(negotiation, item, plan.id));
        } else if (isCieloCard) {
          results.push(await this.generatePendingCieloCharge(negotiationId, item, plan.id));
        } else if (isPaypalCard && item.installments > 1) {
          results.push(await this.generatePaypalSubscriptionCharge(negotiationId, { ...item, totalValueBrl }, plan.id));
        } else if (isPaypalCard) {
          results.push(await this.generatePaypalOrderCharge(negotiationId, { ...item, totalValueBrl }, plan.id));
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

  /**
   * Gera no gateway um boleto futuro que estava AWAITING_RELEASE. Chamado por
   * ReleaseDeferredBoletosService, que já conferiu entrada paga + termo OK e já
   * "pegou" o plano (claimAwaitingRelease) — aqui só emite.
   *
   * repeatIndex é o mesmo que o item teria tido no pedido original, para a chave
   * de idempotência ser a mesma de sempre.
   */
  async generateDeferredBoleto(
    negotiation: {
      id: string;
      customerId: string;
      customer: { id: string; name: string; cpfCnpj: string | null; email: string | null; phone: string | null };
    },
    plan: { id: string; totalValue: Prisma.Decimal | number; installments: number; firstDueDate: Date },
    repeatIndex: number,
  ): Promise<{ plan: any; charges: any[]; error?: string }> {
    const item: NegotiationChargePlanItemInput = {
      method: 'BOLETO',
      totalValue: Number(plan.totalValue),
      installments: plan.installments,
      // Mesmo formato que a tela manda (AAAA-MM-DD) e que vai para a Asaas. O
      // plano foi gravado com new Date('AAAA-MM-DD'), meia-noite UTC, então o
      // corte devolve exatamente a data pedida.
      firstDueDate: plan.firstDueDate.toISOString().slice(0, 10),
      repeatIndex,
    };
    try {
      return item.installments <= 1
        ? await this.generateSingleCharge(negotiation.id, item, plan.id)
        : await this.generateInstallmentCharges(negotiation, item, plan.id);
    } catch (error) {
      const failed = await this.negotiationChargePlansRepository.updateStatus(plan.id, 'FAILED');
      return { plan: failed, charges: [], error: mapAsaasErrorToHttpException(error).message };
    }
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
      .update(`${negotiation.id}:MANUAL:${item.method}:${item.totalValue}:${item.installments}:${item.firstDueDate}${repeatSuffix(item)}`)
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

    // Bic Angola e afins: a cobrança fica na moeda escolhida (valores acima já
    // nela) e o equivalente em R$ vai junto — é ele que abate da negociação na
    // confirmação manual (ver paymentTotalBrl em domain/negotiation-advance.ts).
    const foreign = isForeignItem(item);
    const { charges } = await this.paymentsRepository.createWithCharges({
      customerId: negotiation.customerId,
      negotiationId: negotiation.id,
      totalAmount: item.totalValue,
      gateway: 'MANUAL',
      ...(foreign && { currency: item.currency, totalAmountBrl: item.totalValueBrl }),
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
    }, ...repeatArgs(item));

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
      ...(item.repeatIndex ? { repeatIndex: item.repeatIndex } : {}),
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
      currency: item.currency as PaypalCurrency | undefined,
      amountBrl: item.totalValueBrl,
      dueDate: item.firstDueDate,
    }, ...repeatArgs(item));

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
      currency: item.currency as PaypalCurrency | undefined,
      totalValueBrl: item.totalValueBrl,
      installments: item.installments,
      firstDueDate: item.firstDueDate,
      negotiationChargePlanId: planId,
      ...(item.repeatIndex ? { repeatIndex: item.repeatIndex } : {}),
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
        ? await this.createPixChargeUseCase.execute(dto, ...repeatArgs(item))
        : item.method === 'BOLETO'
          ? await this.createBoletoChargeUseCase.execute(dto, ...repeatArgs(item))
          : await this.createCardChargeUseCase.execute(dto, ...repeatArgs(item));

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
        .update(`${negotiation.customerId}:${item.method}:${item.totalValue}:${item.installments}:${item.firstDueDate}${repeatSuffix(item)}`)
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
