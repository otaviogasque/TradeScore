import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'crypto';
import { ChargeMethod, PaymentGateway, Prisma } from '@prisma/client';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { NegotiationChargePlansRepository } from '../infra/negotiation-charge-plans.repository';
import { ChargesRepository } from '../infra/charges.repository';
import { PaymentsRepository } from '../infra/payments.repository';
import { CreatePixChargeUseCase } from './create-pix-charge.use-case';
import { CreateBoletoChargeUseCase } from './create-boleto-charge.use-case';
import { CreateCardChargeUseCase } from './create-card-charge.use-case';
import { CreatePendingCieloCardChargeUseCase } from './create-pending-cielo-card-charge.use-case';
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
    @Inject(PAYMENT_GATEWAY_ADAPTER)
    private readonly gateway: PaymentGatewayAdapter,
  ) {}

  async execute(negotiationId: string, items: NegotiationChargePlanItemInput[]) {
    const negotiation = await this.negotiationsRepository.findById(negotiationId);
    if (!negotiation) {
      throw new NotFoundException(`Negociação com ID ${negotiationId} não encontrada`);
    }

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

      // Cartão via Cielo hoje só tem o caminho "pendente, cliente preenche depois
      // pelo link" (ver CreatePendingCieloCardChargeUseCase) — não suporta ainda o
      // parcelamento nativo que o Asaas oferece nesse mesmo fluxo em lote.
      if (isCieloCard && item.installments > 1) {
        const skipped = await this.negotiationChargePlansRepository.updateStatus(plan.id, 'SKIPPED');
        results.push({ plan: skipped, charges: [] });
        continue;
      }

      if (!isCieloCard && !GATEWAY_SUPPORTED_METHODS.includes(item.method)) {
        const skipped = await this.negotiationChargePlansRepository.updateStatus(plan.id, 'SKIPPED');
        results.push({ plan: skipped, charges: [] });
        continue;
      }

      try {
        if (isCieloCard) {
          results.push(await this.generatePendingCieloCharge(negotiationId, item, plan.id));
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

  private async generatePendingCieloCharge(
    negotiationId: string,
    item: NegotiationChargePlanItemInput,
    planId: string,
  ) {
    const charge = await this.createPendingCieloCardChargeUseCase.execute({
      negotiationId,
      amount: item.totalValue,
    });

    await this.chargesRepository.linkToPlan(charge.id, planId);
    const generated = await this.negotiationChargePlansRepository.updateStatus(planId, 'GENERATED');
    return { plan: generated, charges: [charge] };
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
