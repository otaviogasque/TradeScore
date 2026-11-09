import { Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'crypto';
import { Prisma } from '@prisma/client';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { assertCustomerNotBlacklisted } from '../../customers/domain/blacklist-rules';
import { assertDiscountApproved } from '../../negotiations/domain/negotiation-rules';
import { PaymentsRepository } from '../infra/payments.repository';
import { ChargesRepository } from '../infra/charges.repository';

interface CreateCieloRecurringChargeInput {
  negotiationId: string;
  totalValue: number;
  installments: number;
  firstDueDate: string;
  negotiationChargePlanId: string;
  // Ver CreatePixChargeUseCase.execute (itens idênticos na mesma negociação).
  repeatIndex?: number;
  // Recorrente AUTOMÁTICO (padrão/ausente): o 1º ciclo tokeniza o cartão
  // (SubmitPublicCieloCardPaymentUseCase) e os demais são cobrados sozinhos pelo
  // scheduler (ProcessCieloRecurringChargesUseCase). Recorrente MANUAL (true):
  // nenhuma Charge é resolvida online — sem link público, sem tokenização, sem
  // scheduler — cada ciclo é confirmado manualmente após comprovante validado,
  // igual ao gateway=MANUAL (ver ConfirmManualChargeUseCase/isManuallyConfirmableCharge),
  // mas preservando gateway=CIELO pra continuar identificável como cartão Cielo nos
  // relatórios/Gestão de Cobranças.
  manual?: boolean;
}

// Cartão via Cielo recorrente: diferente do parcelado (uma única transação que a
// Cielo/bandeira divide em N vezes), aqui são N cobranças de verdade, uma por
// ciclo mensal — a Cielo não tem uma API de assinatura, então o TradeScore pré-cria
// as N Charges (mesmo padrão de generateInstallmentCharges/PayPal Subscriptions) e
// cobra sozinho cada ciclo depois. No modo AUTOMÁTICO, o 1º ciclo é resolvido pelo
// cliente preenchendo o cartão no link público de sempre
// (SubmitPublicCieloCardPaymentUseCase, com tokenização); os demais são cobrados
// automaticamente pelo scheduler (ProcessCieloRecurringChargesUseCase) usando o
// cardToken tokenizado no 1º ciclo — por isso nenhuma Charge aqui recebe cardToken
// ainda. No modo MANUAL (input.manual=true) isso nunca acontece: o cartão é cobrado
// pelo operador fora do sistema (ex.: maquininha própria) e cada ciclo é confirmado
// à mão depois de um comprovante validado.
@Injectable()
export class CreateCieloRecurringChargeUseCase {
  constructor(
    private readonly negotiationsRepository: NegotiationsRepository,
    private readonly paymentsRepository: PaymentsRepository,
    private readonly chargesRepository: ChargesRepository,
  ) {}

  async execute(input: CreateCieloRecurringChargeInput) {
    const negotiation = await this.negotiationsRepository.findById(input.negotiationId);
    if (!negotiation) {
      throw new NotFoundException(`Negociação com ID ${input.negotiationId} não encontrada`);
    }
    assertDiscountApproved(negotiation);
    assertCustomerNotBlacklisted(negotiation.customer, 'emitir cobrança');

    // Sem isso, um duplo clique em "Gerar Links de Pagamento" criava uma segunda
    // assinatura inteira (N novas Charges reais) — o cliente podia acabar sendo
    // cobrado duas vezes por ciclo mensal.
    const batchKey = createHash('sha256')
      .update(
        `${input.negotiationId}:CIELO_RECURRING${input.manual ? '_MANUAL' : ''}:${input.totalValue}:${input.installments}:${input.firstDueDate}${input.repeatIndex ? `:${input.repeatIndex}` : ''}`,
      )
      .digest('hex');
    const existingCharges = await this.chargesRepository.findAllActiveByBatchKey(batchKey);
    if (existingCharges.length > 0) return { charges: existingCharges };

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
        metadata: {
          cycleIndex: i + 1,
          totalCycles: input.installments,
          ...(input.manual ? { manual: true } : {}),
        } as Prisma.InputJsonValue,
        negotiationChargePlanId: input.negotiationChargePlanId,
        // Único por Charge (índice do ciclo) — permite unique de verdade no
        // banco (ver migração) sem colidir entre os N ciclos do mesmo lote.
        idempotencyKey: `${batchKey}:${i}`,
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
