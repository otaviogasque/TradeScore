import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { PaymentsRepository } from '../infra/payments.repository';

interface CreateCieloRecurringChargeInput {
  negotiationId: string;
  totalValue: number;
  installments: number;
  firstDueDate: string;
  negotiationChargePlanId: string;
}

// Cartão via Cielo recorrente: diferente do parcelado (uma única transação que a
// Cielo/bandeira divide em N vezes), aqui são N cobranças de verdade, uma por
// ciclo mensal — a Cielo não tem uma API de assinatura, então o TradeScore pré-cria
// as N Charges (mesmo padrão de generateInstallmentCharges/PayPal Subscriptions) e
// cobra sozinho cada ciclo depois. O 1º ciclo é resolvido pelo cliente preenchendo o
// cartão no link público de sempre (SubmitPublicCieloCardPaymentUseCase, com
// tokenização); os demais são cobrados automaticamente pelo scheduler
// (ProcessCieloRecurringChargesUseCase) usando o cardToken tokenizado no 1º ciclo —
// por isso nenhuma Charge aqui recebe cardToken ainda.
@Injectable()
export class CreateCieloRecurringChargeUseCase {
  constructor(
    private readonly negotiationsRepository: NegotiationsRepository,
    private readonly paymentsRepository: PaymentsRepository,
  ) {}

  async execute(input: CreateCieloRecurringChargeInput) {
    const negotiation = await this.negotiationsRepository.findById(input.negotiationId);
    if (!negotiation) {
      throw new NotFoundException(`Negociação com ID ${input.negotiationId} não encontrada`);
    }

    const installmentAmount = Math.round((input.totalValue / input.installments) * 100) / 100;

    // Date.UTC/getUTC*, não getMonth/setMonth (fuso local do processo) — evita que
    // o vencimento varie um dia dependendo do fuso do servidor (mesmo cuidado do
    // parcelamento PayPal/Asaas).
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
        gateway: 'CIELO' as const,
        metadata: { cycleIndex: i + 1, totalCycles: input.installments } as Prisma.InputJsonValue,
        negotiationChargePlanId: input.negotiationChargePlanId,
      };
    });

    const { charges } = await this.paymentsRepository.createWithCharges({
      customerId: negotiation.customerId,
      negotiationId: negotiation.id,
      totalAmount: input.totalValue,
      gateway: 'CIELO',
      charges: chargesInput,
    });

    return { charges };
  }
}
